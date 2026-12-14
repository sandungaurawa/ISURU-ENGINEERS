CREATE TABLE IF NOT EXISTS public.inventory_reservations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_code varchar(50) NOT NULL UNIQUE,
    transaction_id uuid NOT NULL UNIQUE
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    job_id uuid NOT NULL REFERENCES public.jobs(id) ON DELETE RESTRICT,
    status varchar(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'CLOSED')),
    notes text,
    created_by uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory_reservation_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id uuid NOT NULL
        REFERENCES public.inventory_reservations(id) ON DELETE RESTRICT,
    product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
    inventory_item_id uuid
        REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
    reserved_quantity numeric(12,3) NOT NULL CHECK (reserved_quantity > 0),
    consumed_quantity numeric(12,3) NOT NULL DEFAULT 0
        CHECK (consumed_quantity >= 0),
    released_quantity numeric(12,3) NOT NULL DEFAULT 0
        CHECK (released_quantity >= 0),
    remaining_quantity numeric(12,3) NOT NULL CHECK (remaining_quantity >= 0),
    status varchar(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'CLOSED')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT inventory_reservation_item_quantities_check
        CHECK (reserved_quantity = consumed_quantity + released_quantity + remaining_quantity),
    CONSTRAINT inventory_reservation_item_piece_quantity_check
        CHECK (inventory_item_id IS NULL OR reserved_quantity = 1)
);

CREATE TABLE IF NOT EXISTS public.inventory_reservation_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id uuid NOT NULL
        REFERENCES public.inventory_reservations(id) ON DELETE RESTRICT,
    reservation_item_id uuid NOT NULL
        REFERENCES public.inventory_reservation_items(id) ON DELETE RESTRICT,
    transaction_id uuid NOT NULL
        REFERENCES public.inventory_transactions(id) ON DELETE RESTRICT,
    event_type varchar(20) NOT NULL
        CHECK (event_type IN ('RESERVE', 'RELEASE', 'CONSUME')),
    quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
    notes text,
    created_by uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_job
    ON public.inventory_reservations (job_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_status
    ON public.inventory_reservations (status, job_id);

CREATE INDEX IF NOT EXISTS idx_inventory_reservation_items_product
    ON public.inventory_reservation_items (product_id, status)
    WHERE remaining_quantity > 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_reservation_items_active_piece
    ON public.inventory_reservation_items (inventory_item_id)
    WHERE inventory_item_id IS NOT NULL AND remaining_quantity > 0;

CREATE INDEX IF NOT EXISTS idx_inventory_reservation_events_history
    ON public.inventory_reservation_events (reservation_id, created_at DESC);

ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservation_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_reservation_events ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.reserve_inventory_for_job(
    p_job_id uuid,
    p_notes text,
    p_created_by uuid,
    p_lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_transaction_id uuid;
    v_transaction_code text;
    v_reservation_id uuid;
    v_reservation_code text;
    v_job record;
    v_line jsonb;
    v_product record;
    v_item record;
    v_product_id uuid;
    v_quantity numeric;
    v_balance numeric;
    v_reserved_quantity numeric;
    v_available_quantity numeric;
    v_item_ids uuid[];
    v_selected_count integer;
    v_seen_item_count integer;
    v_total_piece_count integer := 0;
    v_reservation_item_id uuid;
BEGIN
    IF p_created_by IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.app_users
        WHERE id = p_created_by
          AND status = 'approved'
          AND role IN ('admin', 'manager')
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'An approved administrator or manager is required.';
    END IF;

    IF p_job_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A workshop job is required.';
    END IF;

    SELECT id, job_code, status
    INTO v_job
    FROM public.jobs
    WHERE id = p_job_id
    FOR UPDATE;

    IF NOT FOUND OR v_job.status IN ('COMPLETED', 'CANCELLED') THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select an open workshop job.';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Reservation lines must be a JSON array.';
    END IF;

    IF jsonb_array_length(p_lines) < 1
       OR jsonb_array_length(p_lines) > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A reservation must contain between 1 and 100 lines.';
    END IF;

    IF length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Reservation notes exceed the allowed length.';
    END IF;

    v_reservation_code :=
        'RSV-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    v_transaction_code := v_reservation_code;

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        job_id,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'RESERVATION',
        now(),
        v_job.job_code,
        p_job_id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    INSERT INTO public.inventory_reservations (
        reservation_code,
        transaction_id,
        job_id,
        notes,
        created_by
    )
    VALUES (
        v_reservation_code,
        v_transaction_id,
        p_job_id,
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_reservation_id;

    FOR v_line IN
        SELECT value
        FROM jsonb_array_elements(p_lines)
        ORDER BY value->>'product_id'
    LOOP
        IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_line->'product_id') IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Each reservation line needs a material.';
        END IF;

        v_product_id := nullif(v_line->>'product_id', '')::uuid;
        IF v_product_id IS NULL THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Select a valid material for every reservation line.';
        END IF;

        SELECT id, tracking_method
        INTO v_product
        FROM public.products
        WHERE id = v_product_id
          AND is_active = true
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'A selected material is missing or inactive.';
        END IF;

        IF v_product.tracking_method = 'INDIVIDUAL' THEN
            IF v_line ? 'quantity'
               OR jsonb_typeof(v_line->'inventory_item_ids') IS DISTINCT FROM 'array' THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Select individual inventory pieces to reserve.';
            END IF;

            SELECT array_agg(item_id::uuid)
            INTO v_item_ids
            FROM jsonb_array_elements_text(v_line->'inventory_item_ids')
                AS selected_items(item_id);

            IF v_item_ids IS NULL THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Select at least one piece to reserve.';
            END IF;

            v_selected_count := cardinality(v_item_ids);
            IF v_selected_count > 500 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'No more than 500 pieces can be reserved on one line.';
            END IF;

            SELECT count(DISTINCT item_id)
            INTO v_seen_item_count
            FROM unnest(v_item_ids) AS selected_items(item_id);

            IF v_seen_item_count <> v_selected_count THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'A piece cannot appear more than once in a reservation.';
            END IF;

            v_seen_item_count := 0;
            FOR v_item IN
                SELECT id, product_id, item_type, status, voided_at
                FROM public.inventory_items
                WHERE id = ANY(v_item_ids)
                ORDER BY id
                FOR UPDATE
            LOOP
                IF v_item.product_id <> v_product_id
                   OR v_item.status <> 'AVAILABLE'
                   OR v_item.item_type NOT IN ('ORIGINAL', 'OFFCUT')
                   OR v_item.voided_at IS NOT NULL
                   OR EXISTS (
                       SELECT 1
                       FROM public.inventory_reservation_items
                       WHERE inventory_item_id = v_item.id
                         AND remaining_quantity > 0
                   ) THEN
                    RAISE EXCEPTION USING
                        ERRCODE = '22023',
                        MESSAGE = 'One or more selected pieces are unavailable or already reserved.';
                END IF;

                INSERT INTO public.inventory_reservation_items (
                    reservation_id,
                    product_id,
                    inventory_item_id,
                    reserved_quantity,
                    remaining_quantity
                )
                VALUES (
                    v_reservation_id,
                    v_product_id,
                    v_item.id,
                    1,
                    1
                )
                RETURNING id INTO v_reservation_item_id;

                INSERT INTO public.inventory_reservation_events (
                    reservation_id,
                    reservation_item_id,
                    transaction_id,
                    event_type,
                    quantity,
                    created_by
                )
                VALUES (
                    v_reservation_id,
                    v_reservation_item_id,
                    v_transaction_id,
                    'RESERVE',
                    1,
                    p_created_by
                );

                v_seen_item_count := v_seen_item_count + 1;
            END LOOP;

            IF v_seen_item_count <> v_selected_count THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'One or more selected pieces no longer exist.';
            END IF;

            v_total_piece_count := v_total_piece_count + v_selected_count;
            IF v_total_piece_count > 5000 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'A reservation cannot contain more than 5000 individual pieces.';
            END IF;
        ELSIF v_product.tracking_method = 'BULK' THEN
            IF v_line ? 'inventory_item_ids'
               OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number' THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Enter a quantity for the bulk material.';
            END IF;

            v_quantity := (v_line->>'quantity')::numeric;
            IF v_quantity <= 0 OR v_quantity > 10000000 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Bulk reservation quantity is outside the allowed range.';
            END IF;

            INSERT INTO public.inventory_balances (product_id, quantity)
            VALUES (v_product_id, 0)
            ON CONFLICT (product_id) DO NOTHING;

            SELECT quantity
            INTO v_balance
            FROM public.inventory_balances
            WHERE product_id = v_product_id
            FOR UPDATE;

            SELECT coalesce(sum(remaining_quantity), 0)
            INTO v_reserved_quantity
            FROM public.inventory_reservation_items
            WHERE product_id = v_product_id
              AND inventory_item_id IS NULL
              AND remaining_quantity > 0;

            v_available_quantity := v_balance - v_reserved_quantity;
            IF v_available_quantity < v_quantity THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'Available unreserved stock is lower than the requested reservation.';
            END IF;

            INSERT INTO public.inventory_reservation_items (
                reservation_id,
                product_id,
                reserved_quantity,
                remaining_quantity
            )
            VALUES (
                v_reservation_id,
                v_product_id,
                v_quantity,
                v_quantity
            )
            RETURNING id INTO v_reservation_item_id;

            INSERT INTO public.inventory_reservation_events (
                reservation_id,
                reservation_item_id,
                transaction_id,
                event_type,
                quantity,
                created_by
            )
            VALUES (
                v_reservation_id,
                v_reservation_item_id,
                v_transaction_id,
                'RESERVE',
                v_quantity,
                p_created_by
            );
        ELSE
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'The material has an unsupported tracking method.';
        END IF;
    END LOOP;

    RETURN v_reservation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_inventory_reservation(
    p_reservation_id uuid,
    p_notes text,
    p_created_by uuid,
    p_lines jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_transaction_id uuid;
    v_transaction_code text;
    v_reservation record;
    v_reservation_item record;
    v_line jsonb;
    v_reservation_item_id uuid;
    v_quantity numeric;
    v_status text;
BEGIN
    IF p_created_by IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.app_users
        WHERE id = p_created_by
          AND status = 'approved'
          AND role IN ('admin', 'manager')
    ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '42501',
            MESSAGE = 'An approved administrator or manager is required.';
    END IF;

    SELECT id, reservation_code, job_id, status
    INTO v_reservation
    FROM public.inventory_reservations
    WHERE id = p_reservation_id
    FOR UPDATE;

    IF NOT FOUND OR v_reservation.status <> 'ACTIVE' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Select an active reservation to release.';
    END IF;

    IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Release lines must be a JSON array.';
    END IF;

    IF jsonb_array_length(p_lines) < 1
       OR jsonb_array_length(p_lines) > 100 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'A release must contain between 1 and 100 lines.';
    END IF;

    IF length(coalesce(p_notes, '')) > 2000 THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Release notes exceed the allowed length.';
    END IF;

    v_transaction_code :=
        'REL-' ||
        to_char(clock_timestamp(), 'YYYYMMDD-HH24MISSMS') ||
        '-' ||
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

    INSERT INTO public.inventory_transactions (
        transaction_code,
        transaction_type,
        transaction_date,
        reference_number,
        job_id,
        status,
        notes,
        created_by
    )
    VALUES (
        v_transaction_code,
        'RELEASE',
        now(),
        v_reservation.reservation_code,
        v_reservation.job_id,
        'POSTED',
        nullif(btrim(p_notes), ''),
        p_created_by
    )
    RETURNING id INTO v_transaction_id;

    FOR v_line IN
        SELECT value
        FROM jsonb_array_elements(p_lines)
        ORDER BY value->>'reservation_item_id'
    LOOP
        IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
           OR jsonb_typeof(v_line->'reservation_item_id') IS DISTINCT FROM 'string'
           OR jsonb_typeof(v_line->'quantity') IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Each release line needs a reservation item and quantity.';
        END IF;

        v_reservation_item_id := nullif(v_line->>'reservation_item_id', '')::uuid;
        v_quantity := (v_line->>'quantity')::numeric;

        SELECT id, inventory_item_id, reserved_quantity, consumed_quantity,
               released_quantity, remaining_quantity
        INTO v_reservation_item
        FROM public.inventory_reservation_items
        WHERE id = v_reservation_item_id
          AND reservation_id = v_reservation.id
          AND remaining_quantity > 0
        FOR UPDATE;

        IF NOT FOUND
           OR v_quantity <= 0
           OR v_quantity > v_reservation_item.remaining_quantity THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Release quantity exceeds the active reservation amount.';
        END IF;

        IF v_reservation_item.inventory_item_id IS NOT NULL
           AND (v_quantity <> 1 OR v_reservation_item.remaining_quantity <> 1) THEN
            RAISE EXCEPTION USING
                ERRCODE = '22023',
                MESSAGE = 'Release an individual reserved piece one at a time.';
        END IF;

        v_status := CASE
            WHEN v_reservation_item.remaining_quantity - v_quantity = 0
                 THEN 'CLOSED'
            ELSE 'ACTIVE'
        END;

        UPDATE public.inventory_reservation_items
        SET released_quantity = released_quantity + v_quantity,
            remaining_quantity = remaining_quantity - v_quantity,
            status = v_status,
            updated_at = now()
        WHERE id = v_reservation_item.id;

        INSERT INTO public.inventory_reservation_events (
            reservation_id,
            reservation_item_id,
            transaction_id,
            event_type,
            quantity,
            notes,
            created_by
        )
        VALUES (
            v_reservation.id,
            v_reservation_item.id,
            v_transaction_id,
            'RELEASE',
            v_quantity,
            nullif(btrim(p_notes), ''),
            p_created_by
        );
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM public.inventory_reservation_items
        WHERE reservation_id = v_reservation.id
          AND remaining_quantity > 0
    ) THEN
        UPDATE public.inventory_reservations
        SET status = 'CLOSED',
            updated_at = now()
        WHERE id = v_reservation.id;
    END IF;

    RETURN v_transaction_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_inventory_issue_reservations()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_issue record;
    v_reservation record;
    v_reservation_header record;
    v_balance numeric;
    v_total_reserved numeric;
    v_job_reserved numeric;
    v_available numeric;
    v_to_consume numeric;
    v_consumed numeric;
    v_take numeric;
    v_status text;
BEGIN
    IF NEW.movement_type <> 'OUT' THEN
        RETURN NEW;
    END IF;

    SELECT id, transaction_type, job_id
    INTO v_issue
    FROM public.inventory_transactions
    WHERE id = NEW.transaction_id;

    IF NOT FOUND OR v_issue.transaction_type <> 'ISSUE' THEN
        RETURN NEW;
    END IF;

    IF v_issue.job_id IS NULL THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Material issues must be linked to a workshop job.';
    END IF;

    PERFORM 1
    FROM public.products
    WHERE id = NEW.product_id
    FOR UPDATE;

    IF NEW.inventory_item_id IS NOT NULL THEN
        SELECT reservation_id
        INTO v_reservation
        FROM public.inventory_reservation_items
        WHERE inventory_item_id = NEW.inventory_item_id
          AND remaining_quantity > 0
          AND status = 'ACTIVE';

        IF FOUND THEN
            SELECT id, job_id, status
            INTO v_reservation_header
            FROM public.inventory_reservations
            WHERE id = v_reservation.reservation_id
            FOR UPDATE;

            SELECT id, reservation_id, remaining_quantity
            INTO v_reservation
            FROM public.inventory_reservation_items
            WHERE inventory_item_id = NEW.inventory_item_id
              AND remaining_quantity > 0
              AND status = 'ACTIVE'
              AND reservation_id = v_reservation_header.id
            FOR UPDATE;
        END IF;

        IF FOUND THEN
            IF v_reservation_header.status <> 'ACTIVE'
               OR v_reservation_header.job_id <> v_issue.job_id
               OR v_reservation.remaining_quantity <> 1
               OR NEW.quantity <> 1 THEN
                RAISE EXCEPTION USING
                    ERRCODE = '22023',
                    MESSAGE = 'This individual piece is reserved for another job.';
            END IF;

            UPDATE public.inventory_reservation_items
            SET consumed_quantity = consumed_quantity + 1,
                remaining_quantity = 0,
                status = 'CLOSED',
                updated_at = now()
            WHERE id = v_reservation.id;

            INSERT INTO public.inventory_reservation_events (
                reservation_id,
                reservation_item_id,
                transaction_id,
                event_type,
                quantity,
                created_by
            )
            VALUES (
                v_reservation.reservation_id,
                v_reservation.id,
                v_issue.id,
                'CONSUME',
                1,
                (SELECT created_by FROM public.inventory_transactions WHERE id = v_issue.id)
            );

            IF NOT EXISTS (
                SELECT 1
                FROM public.inventory_reservation_items
                WHERE reservation_id = v_reservation.reservation_id
                  AND remaining_quantity > 0
            ) THEN
                UPDATE public.inventory_reservations
                SET status = 'CLOSED',
                    updated_at = now()
                WHERE id = v_reservation.reservation_id;
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    PERFORM r.id
    FROM public.inventory_reservations AS r
    WHERE r.job_id = v_issue.job_id
      AND r.status = 'ACTIVE'
      AND EXISTS (
          SELECT 1
          FROM public.inventory_reservation_items AS ri
          WHERE ri.reservation_id = r.id
            AND ri.product_id = NEW.product_id
            AND ri.inventory_item_id IS NULL
            AND ri.remaining_quantity > 0
      )
    ORDER BY r.id
    FOR UPDATE OF r;

    INSERT INTO public.inventory_balances (product_id, quantity)
    VALUES (NEW.product_id, 0)
    ON CONFLICT (product_id) DO NOTHING;

    SELECT quantity
    INTO v_balance
    FROM public.inventory_balances
    WHERE product_id = NEW.product_id
    FOR UPDATE;

    SELECT coalesce(sum(remaining_quantity), 0)
    INTO v_total_reserved
    FROM public.inventory_reservation_items
    WHERE product_id = NEW.product_id
      AND inventory_item_id IS NULL
      AND remaining_quantity > 0;

    SELECT coalesce(sum(ri.remaining_quantity), 0)
    INTO v_job_reserved
    FROM public.inventory_reservation_items AS ri
    JOIN public.inventory_reservations AS r
      ON r.id = ri.reservation_id
    WHERE ri.product_id = NEW.product_id
      AND ri.inventory_item_id IS NULL
      AND ri.remaining_quantity > 0
      AND ri.status = 'ACTIVE'
      AND r.status = 'ACTIVE'
      AND r.job_id = v_issue.job_id;

    v_available := greatest(v_balance - v_total_reserved + v_job_reserved, 0);
    IF NEW.quantity > v_available THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'Available unreserved stock is lower than the requested issue quantity.';
    END IF;

    v_to_consume := least(NEW.quantity, v_job_reserved);
    v_consumed := 0;

    FOR v_reservation IN
        SELECT ri.id, ri.reservation_id, ri.remaining_quantity
        FROM public.inventory_reservation_items AS ri
        JOIN public.inventory_reservations AS r
          ON r.id = ri.reservation_id
        WHERE ri.product_id = NEW.product_id
          AND ri.inventory_item_id IS NULL
          AND ri.remaining_quantity > 0
          AND ri.status = 'ACTIVE'
          AND r.status = 'ACTIVE'
          AND r.job_id = v_issue.job_id
        ORDER BY ri.id
        FOR UPDATE OF ri
    LOOP
        EXIT WHEN v_consumed >= v_to_consume;
        v_take := least(
            v_reservation.remaining_quantity,
            v_to_consume - v_consumed
        );
        v_status := CASE
            WHEN v_reservation.remaining_quantity - v_take = 0
                THEN 'CLOSED'
            ELSE 'ACTIVE'
        END;

        UPDATE public.inventory_reservation_items
        SET consumed_quantity = consumed_quantity + v_take,
            remaining_quantity = remaining_quantity - v_take,
            status = v_status,
            updated_at = now()
        WHERE id = v_reservation.id;

        INSERT INTO public.inventory_reservation_events (
            reservation_id,
            reservation_item_id,
            transaction_id,
            event_type,
            quantity,
            created_by
        )
        VALUES (
            v_reservation.reservation_id,
            v_reservation.id,
            v_issue.id,
            'CONSUME',
            v_take,
            (SELECT created_by FROM public.inventory_transactions WHERE id = v_issue.id)
        );

        IF NOT EXISTS (
            SELECT 1
            FROM public.inventory_reservation_items
            WHERE reservation_id = v_reservation.reservation_id
              AND remaining_quantity > 0
        ) THEN
            UPDATE public.inventory_reservations
            SET status = 'CLOSED',
                updated_at = now()
            WHERE id = v_reservation.reservation_id;
        END IF;

        v_consumed := v_consumed + v_take;
    END LOOP;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_reserved_inventory_item_state_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.status = 'AVAILABLE'
       AND NEW.status <> 'AVAILABLE'
       AND EXISTS (
           SELECT 1
           FROM public.inventory_reservation_items
           WHERE inventory_item_id = OLD.id
             AND remaining_quantity > 0
             AND status = 'ACTIVE'
       ) THEN
        RAISE EXCEPTION USING
            ERRCODE = '22023',
            MESSAGE = 'This individual piece is reserved and cannot be changed or scrapped.';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_inventory_for_job(uuid, text, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_inventory_for_job(uuid, text, uuid, jsonb)
    TO service_role;

REVOKE ALL ON FUNCTION public.release_inventory_reservation(uuid, text, uuid, jsonb)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_inventory_reservation(uuid, text, uuid, jsonb)
    TO service_role;

REVOKE ALL ON FUNCTION public.enforce_inventory_issue_reservations()
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_reserved_inventory_item_state_change()
    FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS inventory_issue_reservation_guard
    ON public.inventory_transaction_items;
CREATE TRIGGER inventory_issue_reservation_guard
    BEFORE INSERT ON public.inventory_transaction_items
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_inventory_issue_reservations();

DROP TRIGGER IF EXISTS inventory_item_reservation_state_guard
    ON public.inventory_items;
CREATE TRIGGER inventory_item_reservation_state_guard
    BEFORE UPDATE OF status ON public.inventory_items
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_reserved_inventory_item_state_change();
