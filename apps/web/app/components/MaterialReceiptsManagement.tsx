'use client'

import { formatLength } from '@/lib/length'
import LengthInput from './LengthInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'

type Product = {
  purchase_unit?: string | null
  units_per_purchase?: number
  purchase_price?: number | null
  id: string
  sku: string
  name: string
  unit: string
  length: number | null
  length_unit: string | null
  dimension_unit: string | null
  cost_price: number
  tracking_method: 'INDIVIDUAL' | 'BULK'
}

type Supplier = {
  id: string
  name: string
}

type ReceiptLine = {
  transaction_id: string
  product_id: string
  inventory_item_id: string | null
  movement_type: string
  quantity: number
  length: number | null
  length_unit: string | null
  unit_cost: number
  notes?: string | null
  product_name: string
  product_sku: string
  tracking_method: 'INDIVIDUAL' | 'BULK'
  unit: string
}

type Receipt = {
  id: string
  transaction_code: string
  transaction_date: string
  reference_number: string | null
  supplier_name: string | null
  notes: string | null
  can_correct: boolean
  correction: {
    reversal_transaction_id: string
    replacement_transaction_id: string
    replacement_transaction_code: string | null
    created_at: string
  } | null
  items: ReceiptLine[]
}

type ReceiptCorrectionDraft = {
  transactionId: string
  transactionCode: string
  productId: string
  quantity: string
  unitCost: string
  length: string
  lengthUnit: string
}

type ReceiptLineForm = {
  product_id: string
  quantity: string
  unit_cost: string
  length: string
  length_unit: string
}

const emptyLine: ReceiptLineForm = {
  product_id: '',
  quantity: '1',
  unit_cost: '0',
  length: '',
  length_unit: '',
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100'

const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700'

function formatLkr(value: number) {
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export default function MaterialReceiptsManagement({
  userRole, initialProduct,
}: {
  initialProduct?:string
  userRole: string
}) {
  const [products, setProducts] = useState<Product[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [rack,setRack]=useState('')
  const [kind,setKind]=useState('purchase')
  const [supplierId, setSupplierId] = useState('')
  const [shopName, setShopName] = useState('')
  const oneTime = kind === 'purchase' && supplierId === 'one-time'
  const [referenceNumber, setReferenceNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<ReceiptLineForm[]>([{ ...emptyLine }])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [correctionDraft, setCorrectionDraft] =
    useState<ReceiptCorrectionDraft | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const canManage = ['admin', 'manager'].includes(userRole)

  const loadData = useCallback(async () => {
    const [productsResponse, suppliersResponse, receiptsResponse] =
      await Promise.all([
        fetch('/api/products'),
        fetch('/api/suppliers'),
        fetch('/api/material-receipts'),
      ])

    const [productsData, suppliersData, receiptsData] = await Promise.all([
      productsResponse.json(),
      suppliersResponse.json(),
      receiptsResponse.json(),
    ])

    const failedResponse = [
      { response: productsResponse, data: productsData },
      { response: suppliersResponse, data: suppliersData },
      { response: receiptsResponse, data: receiptsData },
    ].find(({ response }) => !response.ok)

    if (failedResponse) {
      throw new Error(
        failedResponse.data.error ||
          failedResponse.data.message ||
          `Request failed (${failedResponse.response.status}).`
      )
    }

    return {
      products: productsData.products as Product[],
      suppliers: suppliersData.suppliers as Supplier[],
      receipts: receiptsData.receipts as Receipt[],
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function fetchData() {
      try {
        const data = await loadData()
        if (!cancelled) {
          const selected=data.products.find(p=>p.id===initialProduct)
          if(selected)setLines([{...emptyLine,product_id:selected.id,unit_cost:String(selected.purchase_price??selected.cost_price??0),length:selected.length?String(selected.length):'',length_unit:selected.length_unit||selected.dimension_unit||''}])
          setProducts(data.products)
          setSuppliers(data.suppliers)
          setReceipts(data.receipts)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Unable to load material receipt data.'
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void fetchData()

    return () => {
      cancelled = true
    }
  }, [loadData,initialProduct])

  function updateLine(index: number, patch: Partial<ReceiptLineForm>) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line
      )
    )
  }

  function selectProduct(index: number, productId: string) {
    const product = products.find((item) => item.id === productId)
    updateLine(index, {
      product_id: productId,
      unit_cost: kind==='cut' ? '' : product ? String(product.purchase_price ?? product.cost_price ?? 0) : '0',
      length: kind!=='cut'&&product?.length ? String(product.length) : '',
      length_unit:
        product?.length_unit || product?.dimension_unit || '',
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      if (oneTime && !shopName.trim()) throw Error('Enter the shop name.')
      const payloadLines = lines.map((line) => {
        const product = products.find((item) => item.id === line.product_id)
        if (!product) throw new Error('Choose a material for every receipt line.')

        if(kind==='cut'&&(product.tracking_method!=='INDIVIDUAL'||!line.length))throw Error('Choose individual stock and enter the actual cut length.')
        const quantity = Number(line.quantity)
        const unitCost = Number(line.unit_cost)
        const length = line.length.trim() ? Number(line.length) : undefined

        if (
          !Number.isFinite(quantity) ||
          quantity <= 0 ||
          (product.tracking_method === 'INDIVIDUAL' &&
            (!Number.isInteger(quantity) || quantity > 500)) ||
          !line.unit_cost.trim() || !Number.isFinite(unitCost) ||
          unitCost < 0 ||
          (length !== undefined &&
            (!Number.isFinite(length) || length <= 0))
        ) {
          throw new Error('Check the quantity, piece length, and unit cost.')
        }

        return {
          product_id: product.id,
          quantity,
          unit_cost: unitCost,
          ...(product.purchase_unit ? {
            purchase_unit: product.purchase_unit,
            units_per_purchase: product.units_per_purchase,
            stock_unit: product.unit,
          } : {}),
          ...(product.tracking_method === 'INDIVIDUAL' && length !== undefined
            ? {
                length,
                length_unit:
                  line.length_unit ||
                  product.length_unit ||
                  product.dimension_unit ||
                  '',
              }
            : {}),
        }
      })

      const response = await fetch('/api/material-receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rack:rack.trim(),opening:kind!=='purchase',cut_piece:kind==='cut',
          supplier_id: oneTime ? null : supplierId || null,
          one_time_shop: oneTime ? shopName.trim() : undefined,
          reference_number: referenceNumber.trim() || null,
          notes: [kind==='purchase'?'':kind==='cut'?'[Opening stock · cut pieces]':'[Opening stock]',rack.trim()?'Location · '+rack.trim():'',notes.trim()].filter(Boolean).join(' · ')||null,
          lines: payloadLines,
        }),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to post material receipt.')
      }

      setRack('')
      setKind('purchase')
      setSupplierId('')
      setShopName('')
      setReferenceNumber('')
      setNotes('')
      setLines([{ ...emptyLine }])

      setSuccess('Material receipt posted and inventory updated.')
      try {
        const data = await loadData()
        setProducts(data.products)
        setSuppliers(data.suppliers)
        setReceipts(data.receipts)
      } catch (refreshError) {
        setError(
          refreshError instanceof Error
            ? `Receipt posted, but history could not be refreshed: ${refreshError.message}`
            : 'Receipt posted, but history could not be refreshed.'
        )
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to post material receipt.'
      )
    } finally {
      setSaving(false)
    }
  }

  function startCorrection(receipt: Receipt) {
    const firstItem = receipt.items[0]
    if (!receipt.can_correct || !firstItem) return

    setError('')
    setSuccess('')
    setCorrectionDraft({
      transactionId: receipt.id,
      transactionCode: receipt.transaction_code,
      productId: firstItem.product_id,
      quantity: String(
        receipt.items.reduce((total, item) => total + Number(item.quantity), 0)
      ),
      unitCost: String(firstItem.unit_cost),
      length: firstItem.length === null ? '' : String(firstItem.length),
      lengthUnit: firstItem.length_unit ?? '',
    })
  }

  async function handleCorrectionSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()
    if (!correctionDraft) return

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch('/api/material-receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correction_of: correctionDraft.transactionId,
          lines: [
            {
              product_id: correctionDraft.productId,
              quantity: Number(correctionDraft.quantity),
              unit_cost: Number(correctionDraft.unitCost),
              length: Number(correctionDraft.length),
              length_unit: correctionDraft.lengthUnit,
            },
          ],
        }),
      })
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to correct material receipt.')
      }

      setCorrectionDraft(null)
      setSuccess(
        `Receipt corrected. Replacement receipt ${result.correction.replacement_transaction_code} was posted.`
      )

      try {
        const data = await loadData()
        setProducts(data.products)
        setSuppliers(data.suppliers)
        setReceipts(data.receipts)
      } catch (refreshError) {
        setError(
          refreshError instanceof Error
            ? `Receipt corrected, but history could not be refreshed: ${refreshError.message}`
            : 'Receipt corrected, but history could not be refreshed.'
        )
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to correct material receipt.'
      )
    } finally {
      setSaving(false)
    }
  }

  if (!canManage) {
    return (
      <div className="rounded-xl border border-red-100 bg-white p-6">
        <h1 className="text-xl font-semibold text-red-700">Access restricted</h1>
        <p className="mt-2 text-sm text-gray-600">
          Only administrators and managers can post material receipts.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Add Stock</h1>
        <p className="mt-1 text-sm text-gray-500">
          Record a delivery or count what is already in the workshop. No job is needed.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {correctionDraft && (
        <form
          onSubmit={handleCorrectionSubmit}
          className="space-y-4 rounded-xl border border-amber-300 bg-amber-50 p-5"
        >
          <div>
            <h2 className="text-lg font-semibold text-amber-950">
              Correct receipt {correctionDraft.transactionCode}
            </h2>
            <p className="mt-1 text-sm text-amber-900">
              This atomically reverses its unused pieces and posts the corrected
              receipt. The original receipt remains in the audit history.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="correction-quantity" className={labelClass}>
                Correct number of pieces
              </label>
              <input
                id="correction-quantity"
                type="number"
                min="1"
                max="500"
                step="1"
                required
                value={correctionDraft.quantity}
                onChange={(event) =>
                  setCorrectionDraft({
                    ...correctionDraft,
                    quantity: event.target.value,
                  })
                }
                className={inputClass}
                disabled={saving}
              />
            </div>
            <div className="sm:col-span-2">
              <LengthInput label="Correct length per piece" value={correctionDraft.length} unit={correctionDraft.lengthUnit}
                disabled={saving} required change={(length,lengthUnit)=>setCorrectionDraft({...correctionDraft,length,lengthUnit})} />
            </div>
            <div>
              <label htmlFor="correction-cost" className={labelClass}>
                Cost per piece (LKR)
              </label>
              <input
                id="correction-cost"
                type="number"
                min="0"
                max="1000000000000"
                step="0.01"
                required
                value={correctionDraft.unitCost}
                onChange={(event) =>
                  setCorrectionDraft({
                    ...correctionDraft,
                    unitCost: event.target.value,
                  })
                }
                className={inputClass}
                disabled={saving}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
            >
              {saving ? 'Correcting receipt…' : 'Confirm correction'}
            </button>
            <button
              type="button"
              onClick={() => setCorrectionDraft(null)}
              disabled={saving}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Stock source<select className={inputClass} value={kind} disabled={saving} onChange={e=>{
 const next=e.target.value
 if(kind==='cut'||next==='cut'){
 setLines(old=>old.map(line=>{
 const product=products.find(p=>p.id===line.product_id)
 if(next==='cut'&&product?.tracking_method==='BULK')return {...emptyLine}
 return {...line,length:next==='cut'||!product?.length?'':String(product.length),
 length_unit:product?.length_unit||product?.dimension_unit||'',
 unit_cost:next==='cut'?'':String(product?.purchase_price??product?.cost_price??0)}
 }))
 }
 if(next!=='purchase' && supplierId==='one-time')setSupplierId('')
 setKind(next)
}}><option value="purchase">New purchase</option><option value="opening">Opening stock · full bars or supplies</option><option value="cut">Opening stock · cut pieces</option></select></label>
        <label className={labelClass}>Rack / location (optional)<input className={inputClass} value={rack} disabled={saving} maxLength={80} onChange={e=>setRack(e.target.value)} placeholder="e.g. Rack C"/></label></div>
        {kind!=='purchase'&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Only count stock not already recorded. Enter the value per piece for job costing. This will not create an expense. {kind==='cut'&&'Use a separate line for each length.'}</p>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="receipt-supplier" className={labelClass}>
              Supplier
            </label>
            <select
              id="receipt-supplier"
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
              className={inputClass}
              disabled={saving || loading}
            >
              <option value="">Select supplier (optional)</option>
              {kind==='purchase' && <option value="one-time">One-time shop · No registration</option>}
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
            {oneTime && (
              <div className="mt-3 rounded-xl border border-(--brand-line) bg-stone-50 p-3">
                <label className={labelClass} htmlFor="receipt-shop">Shop name *</label>
                <input id="receipt-shop" className={inputClass} required maxLength={120}
                  value={shopName} disabled={saving} onChange={e=>setShopName(e.target.value)}
                  placeholder="e.g. City Hardware, Kesbewa" />
                <p className="mt-1 text-xs text-stone-600">Saved on this receipt only. No supplier account will be created.</p>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="receipt-reference" className={labelClass}>
              Supplier reference / invoice number
            </label>
            <input
              id="receipt-reference"
              value={referenceNumber}
              onChange={(event) => setReferenceNumber(event.target.value)}
              maxLength={100}
              className={inputClass}
              disabled={saving}
            />
          </div>
        </div>

        <div className="space-y-4">
          {lines.map((line, index) => {
            const product = products.find((item) => item.id === line.product_id)
            const individual = product?.tracking_method === 'INDIVIDUAL'
            const pack = product?.purchase_unit
            const factor = Number(product?.units_per_purchase ?? 1)
            const whole = individual || !!pack || product?.unit === 'Piece'

            return (
              <div
                key={index}
                className="grid gap-3 rounded-lg border border-gray-200 p-4 sm:grid-cols-2 lg:grid-cols-6"
              >
                <div className="sm:col-span-2 lg:col-span-2">
                  <label htmlFor={`receipt-product-${index}`} className={labelClass}>
                    Material
                  </label>
                  <select
                    id={`receipt-product-${index}`}
                    value={line.product_id}
                    onChange={(event) => selectProduct(index, event.target.value)}
                    required
                    className={inputClass}
                    disabled={saving || loading}
                  >
                    <option value="">Select material</option>
                    {products.filter(item=>kind!=='cut'||item.tracking_method==='INDIVIDUAL').map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.sku} — {item.name} ({item.tracking_method==='INDIVIDUAL'?'pieces':item.unit})
                      </option>
                    ))}
                  </select>
                  {product && (
                    <p className="mt-1 text-xs text-gray-500">
                      Tracked {individual ? 'piece by piece' : `in ${product.unit}`}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor={`receipt-quantity-${index}`} className={labelClass}>
                    {individual ? 'Pieces' : `Quantity (${pack || product?.unit || 'unit'})`}
                  </label>
                  <input
                    id={`receipt-quantity-${index}`}
                    type="number"
                    min={whole ? 1 : 0.001}
                    max={individual ? 500 : 10000000}
                    step={whole ? 1 : 'any'}
                    required
                    value={line.quantity}
                    onChange={(event) =>
                      updateLine(index, { quantity: event.target.value })
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </div>

                <div>
                  <label htmlFor={`receipt-cost-${index}`} className={labelClass}>
                    {individual ? 'Cost per piece (LKR)' : `Cost per ${pack || product?.unit || 'unit'} (LKR)`}
                  </label>
                  <input
                    id={`receipt-cost-${index}`}
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={line.unit_cost}
                    onChange={(event) =>
                      updateLine(index, { unit_cost: event.target.value })
                    }
                    className={inputClass}
                    disabled={saving}
                  />
                </div>

                {pack && product && (
                  <div className="col-span-full rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                    <strong>{line.quantity || 0} {pack} × {factor} = {Number((Number(line.quantity) * factor).toFixed(3))} {product.unit}</strong>
                    <p>{formatLkr(Number(line.unit_cost) * Number(line.quantity))} total · LKR {Number((Number(line.unit_cost) / factor).toFixed(8))} per {product.unit}</p>
                    <p className="text-xs">Future issues use this unit cost. For a different pack size, update Materials first.</p>
                  </div>
                )}
                {individual && (
                  <div className="md:col-span-2">
                    <LengthInput required={kind==='cut'} label={kind==='cut'?'Actual cut length':'Piece length (optional)'} value={line.length} unit={line.length_unit}
                      disabled={saving} change={(length,length_unit)=>updateLine(index,{length,length_unit})} />
                  </div>
                )}

                {lines.length > 1 && (
                  <div className="flex items-end lg:col-span-6">
                    <button
                      type="button"
                      onClick={() =>
                        setLines((current) =>
                          current.filter((_, lineIndex) => lineIndex !== index)
                        )
                      }
                      className="text-sm font-medium text-red-600 hover:text-red-800"
                      disabled={saving}
                    >
                      Remove line
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <div>
          <label htmlFor="receipt-notes" className={labelClass}>
            Notes
          </label>
          <textarea
            id="receipt-notes"
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={inputClass}
            disabled={saving}
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setLines((current) => [...current, { ...emptyLine }])}
            disabled={saving || correctionDraft !== null || lines.length >= 100}
            className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            + Another material or length
          </button>
          <strong className="text-sm text-gray-900">Total · {formatLkr(lines.reduce((sum,line)=>sum+Number(line.quantity)*Number(line.unit_cost),0))}</strong>
          <button
            type="submit"
            disabled={
              saving ||
              loading ||
              correctionDraft !== null ||
              products.length === 0
            }
            className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Saving…' : kind==='purchase'?'Save purchase':'Save opening stock'}
          </button>
        </div>
        {products.length === 0 && !loading && (
          <p className="text-sm text-amber-700">
            Add an active material before recording a receipt.
          </p>
        )}
      </form>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent receipts</h2>
        </div>
        {loading ? (
          <p className="p-5 text-sm text-gray-500">Loading receipts…</p>
        ) : receipts.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">No material receipts recorded yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {receipts.map((receipt) => (
              <article key={receipt.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {receipt.transaction_code}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {new Date(receipt.transaction_date).toLocaleString('en-LK')}
                      {receipt.supplier_name ? ` · ${receipt.supplier_name}` : ''}
                      {receipt.reference_number
                        ? ` · Ref: ${receipt.reference_number}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      receipt.correction
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-green-50 text-green-700'
                    }`}
                  >
                    {receipt.correction ? 'Corrected' : 'Posted'}
                  </span>
                </div>
                <ul className="mt-3 space-y-1 text-sm text-gray-700">
                  {receipt.items.map((item, index) => (
                    <li key={`${receipt.id}-${item.product_id}-${index}`}>
                      {item.product_sku} — {item.product_name}: {item.quantity}{' '}
                      {item.tracking_method === 'INDIVIDUAL'
                        ? 'piece(s)'
                        : item.unit}
                      {item.length
                        ? ` · ${formatLength(Number(item.length), item.length_unit)} each`
                        : ''}
                      {' · '}
                      {formatLkr(Number(item.unit_cost) || 0)} per unit
                      {item.notes && <div className="text-xs text-gray-500">{item.notes}</div>}
                    </li>
                  ))}
                </ul>
                {receipt.notes && (
                  <p className="mt-2 text-sm text-gray-500">{receipt.notes}</p>
                )}
                {receipt.correction && (
                  <p className="mt-2 text-sm text-amber-800">
                    Reversed with an audit record and replaced by{' '}
                    {receipt.correction.replacement_transaction_code ??
                      'a corrected receipt'}
                    .
                  </p>
                )}
                {receipt.can_correct && (
                  <button
                    type="button"
                    onClick={() => startCorrection(receipt)}
                    disabled={saving || correctionDraft !== null}
                    className="mt-3 rounded-lg border border-amber-300 px-3 py-2 text-sm font-medium text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                  >
                    Correct this receipt
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
