import { getCurrentUser } from '@/lib/auth/session'
import { NextResponse } from 'next/server'

type Topic = { title: string; siTitle: string; steps: [string, string, string][] }

const topics: Topic[] = [
  {
    title: 'Steel rack from quote to payment',
    siTitle: 'රාක්කයක් සඳහා මිල දීමේ සිට මුදල් ලැබීම දක්වා',
    steps: [
      [
        'customers',
        'Find the customer by phone first. Add a new Individual or Business only if missing. Check the customer code.',
        'මුලින් දුරකථන අංකයෙන් සොයන්න. නැත්නම් Individual හෝ Business තෝරා පාරිභෝගිකයා එකතු කර අංකය බලන්න.',
      ],
      [
        'quotations',
        'Choose Racks & Shelving. Enter measurements, attach a sketch and add bars, paint and labour. Check the total before sharing the PDF. Use Quick Quote if the customer is unknown.',
        'Racks & Shelving තෝරා මිනුම්, කටු සටහන, බාර්, තීන්ත සහ වැඩ කුලිය ඇතුළත් කරන්න. PDF එක යැවීමට පෙර එකතුව බලන්න. නම නොදන්නා විට Quick Quote භාවිත කරන්න.',
      ],
      [
        'quotations',
        'After sending, select Mark sent. Once the customer agrees, choose Approve then Create job. Link a customer if prompted.',
        'යැවූ පසු Mark sent ඔබන්න. පාරිභෝගිකයා එකඟ වූ පසු Approve සහ Create job තෝරන්න. අවශ්‍ය නම් පාරිභෝගිකයා සම්බන්ධ කරන්න.',
      ],
      [
        'jobs',
        'Find the job by code. Record LKR 30,000 under Customer advances when received. Use Edit to set In progress and the due date.',
        'වැඩ අංකයෙන් සොයන්න. රු. 30,000 ලැබුණු විට Customer advances යටතේ සටහන් කරන්න. Edit මඟින් In progress සහ නිම කළ යුතු දිනය තෝරන්න.',
      ],
      [
        'use-materials',
        'Select the job and actual stock used. For 14 bars of 20 ft, use 13 whole and cut 14 ft from the last. Check that 6 ft remains reusable.',
        'වැඩය හා භාවිත කළ තොගය තෝරන්න. අඩි 20 බාර් 14කින් 13ක් සම්පූර්ණයෙන් ගෙන අවසාන එකෙන් අඩි 14ක් කපන්න. අඩි 6ක් නැවත භාවිතයට ඉතිරිද බලන්න.',
      ],
      [
        'jobs',
        'Check costs under Job details. Mark Completed when the work is finished. For a small repair without a quotation use Create Job directly.',
        'Job details තුළ වියදම් බලන්න. වැඩ නිම වූ විට Completed කරන්න. මිල ගණන් පත්‍රයක් නැති සුළු අලුත්වැඩියාවකට කෙළින්ම Create Job භාවිත කරන්න.',
      ],
      [
        'invoices',
        'Create the invoice for this job. Issue only if Draft. On LKR 82,250 with the advance applied, collect and record only LKR 52,250. Check Paid and zero balance.',
        'වැඩයට invoice එක සාදන්න. Draft නම් පමණක් Issue කරන්න. රු. 82,250න් අත්තිකාරම අඩු වී ඇත්නම් ඉතිරි රු. 52,250 ලැබුණු විට එය පමණක් සටහන් කරන්න. Paid සහ ශේෂය 0 දැයි බලන්න.',
      ],
    ],
  },
  {
    title: 'Materials, stock and scrap',
    siTitle: 'ද්‍රව්‍ය, තොග සහ අබලි',
    steps: [
      [
        'categories',
        'Choose a category, subcategory and standard size. Check the SKU and unit. Use Individual for separate bars and Bulk for supplies counted together.',
        'වර්ගය, උපවර්ගය සහ සම්මත ප්‍රමාණය තෝරන්න. SKU සහ ඒකකය බලන්න. බාර් වෙන වෙනම තබන්න Individual ද, එකතුව ගණන් කරන ද්‍රව්‍ය සඳහා Bulk ද තෝරන්න.',
      ],
      [
        'suppliers',
        'Look up the supplier before adding a regular shop. Check the phone number to avoid duplicates.',
        'නිතර මිලදී ගන්නා වෙළඳසැල එකතු කිරීමට පෙර නම සහ දුරකථන අංකය සොයන්න.',
      ],
      [
        'material-receipts',
        'Use opening stock for items already on hand. For a purchase enter the shop, quantity, length where applicable and cost. Rack location is optional.',
        'දැනට තිබෙන ද්‍රව්‍ය සඳහා Opening stock තෝරන්න. මිලදී ගැනීමකට වෙළඳසැල, ප්‍රමාණය, අදාළ නම් දිග සහ පිරිවැය දාන්න. රාක්කය අනිවාර්ය නැහැ.',
      ],
      [
        'inventory',
        'Expand a material to see full bars and usable offcuts. Check the remaining length before cutting.',
        'ද්‍රව්‍යය විවෘත කර සම්පූර්ණ බාර් හා ඉතිරි කෑලි බලන්න. කැපීමට පෙර දිග බලන්න.',
      ],
      [
        'scrap',
        'Record existing scrap by weight without a job. Keep reusable pieces in stock. When selling, check the remaining kg.',
        'පරණ අබලි වැඩයකට සම්බන්ධ නොකර බර අනුව දාන්න. භාවිත කළ හැකි කෑලි තොගයේ තබන්න. විකිණීමේදී ඉතිරි කිලෝ ගණන බලන්න.',
      ],
      [
        'material-history',
        'Check movements before repeating a stock entry.',
        'තොග සටහනක් නැවත දාන්න පෙර ගනුදෙනු ඉතිහාසය බලන්න.',
      ],
    ],
  },
  {
    title: 'Tools and maintenance',
    siTitle: 'උපකරණ හා නඩත්තුව',
    steps: [
      [
        'tools-register',
        'Register a drill with its serial number, photo and location. Note its tool code.',
        'ඩ්‍රිල් එකේ අනුක්‍රමික අංකය, ඡායාරූපය සහ ස්ථානය දාන්න. උපකරණ කේතය බලන්න.',
      ],
      [
        'tools-issue',
        'Match the code and record who takes the tool.',
        'කේතය සසඳා උපකරණය ගෙන යන පුද්ගලයා සටහන් කරන්න.',
      ],
      [
        'tools-return',
        'Check the condition on return and record damage.',
        'ආපසු ගන්නා විට තත්ත්වය පරීක්ෂා කර හානි සටහන් කරන්න.',
      ],
      [
        'tools-list',
        'Open Details to update repair cost and next service date.',
        'Details තුළ අලුත්වැඩියා වියදම හා ඊළඟ සේවා දිනය යාවත්කාලීන කරන්න.',
      ],
    ],
  },
  {
    title: 'Attendance and wages',
    siTitle: 'පැමිණීම සහ වැටුප්',
    steps: [
      [
        'labour',
        'Add the worker and daily wage. Record attendance once for the day. Leave the job blank when work spans several jobs.',
        'සේවකයා සහ දිනක වැටුප දාන්න. දවසට එක් වරක් පැමිණීම සටහන් කරන්න. වැඩ කිහිපයකට සහභාගී වුණොත් Job හිස්ව තබන්න.',
      ],
      [
        'labour',
        'Record advances separately. Before paying payroll, check paid days and deductions. Half a day at LKR 4,000 earns LKR 2,000 before deductions.',
        'අත්තිකාරම් වෙනම දාන්න. වැටුප් ගෙවීමට පෙර දින සහ අඩුකිරීම් බලන්න. දිනකට රු. 4,000 නම් අඩුකිරීම් පෙර වරුවට රු. 2,000යි.',
      ],
    ],
  },
  {
    title: 'Payments, expenses and reports',
    siTitle: 'ගෙවීම්, වියදම් සහ වාර්තා',
    steps: [
      [
        'bank-accounts',
        'Check account name, number and branch before including bank details on a document.',
        'මුද්‍රණයට පෙර ගිණුමේ නම, අංකය සහ ශාඛාව බලන්න.',
      ],
      [
        'invoices',
        'Choose Cash or Bank transfer for money received. Check the invoice balance and transfer reference before saving.',
        'ලැබුණු මුදලට Cash හෝ Bank transfer තෝරන්න. සුරැකීමට පෙර ශේෂය හා බැංකු යොමු අංකය බලන්න.',
      ],
      [
        'expenses',
        'Link transport or outsourced work to the job. Avoid counting stock usage again as an extra job expense.',
        'ප්‍රවාහනය හෝ පිටතට දුන් වැඩ අදාළ වැඩයට සම්බන්ධ කරන්න. තොගයෙන් ගත් ද්‍රව්‍ය පිරිවැය නැවත වියදමක් ලෙස දාන්න එපා.',
      ],
      [
        'reports',
        'Check the reporting period. Compare invoiced amounts with payments received and outstanding balances.',
        'වාර්තාවේ කාල සීමාව බලන්න. බිල් කළ මුදල්, ලැබුණු ගෙවීම් හා හිඟ ශේෂ සසඳන්න.',
      ],
    ],
  },
  {
    title: 'Workshop requests and approvals',
    siTitle: 'වැඩපළ ඉල්ලීම් හා අනුමැතිය',
    steps: [
      [
        'requests',
        'Staff send job progress, material use, returns or tool damage with a code. Managers forward corrections and sensitive actions here for Admin.',
        'සේවකයන් වැඩ ප්‍රගතිය, ද්‍රව්‍ය භාවිතය, ආපසු දීම් හෝ හානි අංකය සමඟ යවයි. කළමනාකරු සංශෝධන වැනි ඉල්ලීම් පරිපාලක වෙත යවයි.',
      ],
      [
        'requests',
        'Check the original record. Perform the approved action once in its module, then mark Done here. Decline invalid requests. A decision alone does not update stock or pay.',
        'මුල් සටහන බලන්න. අදාළ අංශයේ ක්‍රියාව එක් වරක් කර පසුව Done කරන්න. වැරදි ඉල්ලීම් Decline කරන්න. තීරණය පමණක් තොග හෝ වැටුප් වෙනස් නොකරයි.',
      ],
      ['audit-log', 'Check who submitted and reviewed each request.', 'ඉල්ලීම යැවූ හා පරීක්ෂා කළ පුද්ගලයන් බලන්න.'],
    ],
  },
  {
    title: 'Navigation and access',
    siTitle: 'මෙනුව සහ ප්‍රවේශය',
    steps: [
      [
        'dashboard',
        'Use Ctrl + K to find a page. Pin frequent pages to Quick Access. Change language in the top bar.',
        'පිටුවක් සොයන්න Ctrl + K ඔබන්න. නිතර යන පිටු Quick Access වෙත pin කරන්න. ඉහළ මෙනුවෙන් භාෂාව මාරු කරන්න.',
      ],
      [
        'users',
        'Review pending registrations and check the role before approval. Confirm the username before resetting a password.',
        'ලියාපදිංචි ඉල්ලීම් අනුමත කිරීමට පෙර role එක බලන්න. මුරපදය වෙනස් කිරීමට පෙර username එක තහවුරු කරන්න.',
      ],
      [
        'requests',
        'Open Staff accounts · Worker links. Match the username to the worker code and confirm Link. Unlink before reassigning.',
        'Staff accounts · Worker links විවෘත කර පරිශීලක නම හා සේවක අංකය සසඳා Link තෝරන්න. වෙනස් කිරීමට පෙර Unlink කරන්න.',
      ],
      [
        'audit-log',
        'Find the action and check who made the change and when.',
        'අදාළ ක්‍රියාව සොයා වෙනස කළ පුද්ගලයා හා වේලාව බලන්න.',
      ],
    ],
  },
]

const flows = [
  [
    'Customer|Quotation|Approval|Job|Optional advance|Fabrication|Invoice|Payment|Profit review',
    'පාරිභෝගිකයා|මිල ගණන්|අනුමැතිය|වැඩය|අත්තිකාරමක් ඇත්නම්|නිෂ්පාදනය|බිල්පත|ගෙවීම|ලාභය',
  ],
  [
    'Customer|Quote & drawing|Approve|Create job|Complete|Invoice|Payment',
    'පාරිභෝගිකයා|මිල හා සැලැස්ම|අනුමැතිය|වැඩය අරඹන්න|නිම කරන්න|බිල්පත|ගෙවීම',
  ],
  [
    'Catalogue|Receive stock|Issue to job|Cut or use|Return offcuts to stock or sell scrap',
    'නාමාවලිය|තොග ලැබීම|වැඩයට නිකුත් කිරීම|කැපීම හෝ භාවිතය|කෑලි තොගයට හෝ අබලි විකිණීමට',
  ],
  ['Register|Issue|Return|Inspect|Service or store', 'ලියාපදිංචිය|නිකුත් කිරීම|ආපසු ගැනීම|පරීක්ෂාව|සේවාව හෝ ගබඩාව'],
  [
    'Worker|Attendance|Deduct advances|Generate payroll|Admin pays',
    'සේවකයා|පැමිණීම|අත්තිකාරම් අඩු කිරීම|වැටුප් සැකසීම|පරිපාලක ගෙවීම',
  ],
  [
    'Invoice|Apply advance|Collect balance|Compare expenses|Reports',
    'බිල්පත|අත්තිකාරම අඩු කිරීම|ශේෂය ලබාගැනීම|වියදම් සැසඳීම|වාර්තා',
  ],
  [
    'Request|Verify|Perform action or decline|Review result|Audit',
    'ඉල්ලීම|පරීක්ෂාව|ක්‍රියාව සිදු කිරීම හෝ ප්‍රතික්ෂේප කිරීම|ප්‍රතිඵලය|විගණනය',
  ],
  [
    'Registration|Admin review|Role|Worker link if needed|Audit',
    'ලියාපදිංචිය|පරිපාලක පරීක්ෂාව|භූමිකාව|අවශ්‍ය නම් සේවක සම්බන්ධය|විගණනය',
  ],
]
// Node centres use a three-column grid. Side branches join only where indicated.
const map = [
  [1, 0, 'Customer inquiry', 'පාරිභෝගික විමසීම', 'customers'],
  [1, 1, 'Quotation needed?', 'මිල ගණන් අවශ්‍යද?', '', 'decision'],
  [0, 2, 'Create direct job', 'කෙළින්ම වැඩය සාදන්න', 'jobs'],
  [1, 2, 'Customer or Quick Quote', 'පාරිභෝගිකයා හෝ Quick Quote', 'quotations'],
  [1, 3, 'Sketch & measurements', 'සැලැස්ම හා මිනුම්', 'quotations'],
  [1, 4, 'Materials, labour & profit estimate', 'ද්‍රව්‍ය, ශ්‍රමය හා අපේක්ෂිත ලාභය', 'quotations'],
  [1, 5, 'Print / PDF / WhatsApp', 'මුද්‍රණය / PDF / WhatsApp', 'quotations'],
  [1, 6, 'Customer decision?', 'පාරිභෝගික තීරණය?', '', 'decision'],
  [2, 6, 'Revise quotation', 'මිල ගණන් සංශෝධනය', 'quotations'],
  [2, 7, 'Rejected · Stop', 'ප්‍රතික්ෂේපයි · අවසන්', 'quotations', 'stop'],
  [1, 7, 'Link customer & create job', 'පාරිභෝගිකයා සම්බන්ධ කර වැඩය සාදන්න', 'quotations'],
  [1, 8, 'Workshop job', 'වැඩපළේ වැඩය', 'jobs', 'main'],
  [2, 8, 'Optional advance', 'අත්තිකාරමක් ඇත්නම්', 'jobs'],
  [1, 9, 'Fabrication', 'නිෂ්පාදනය', 'jobs', 'main'],
  [0, 10, 'Tools & equipment', 'උපකරණ භාවිතය', 'tools'],
  [1, 10, 'Material use & offcuts', 'ද්‍රව්‍ය භාවිතය හා ඉතිරි කෑලි', 'use-materials'],
  [2, 10, 'Job expenses', 'වැඩයට අදාළ වියදම්', 'expenses'],
  [1, 11, 'Complete job', 'වැඩය අවසන් කරන්න', 'jobs'],
  [0, 12, 'Job cost analysis', 'වැඩයේ පිරිවැය', 'jobs'],
  [1, 12, 'Invoice less advance', 'අත්තිකාරම අඩු කළ බිල්පත', 'invoices'],
  [1, 13, 'Collect payment', 'ගෙවීම ලබාගන්න', 'invoices'],
  [1, 14, 'Balance due?', 'හිඟ මුදලක් තිබේද?', '', 'decision'],
  [2, 14, 'Follow up on balance', 'හිඟ මුදල ගැන විමසන්න', 'invoices'],
  [1, 15, 'Fully paid', 'සම්පූර්ණයෙන් ගෙවා ඇත', 'invoices', 'main'],
  [0, 15, 'Profit analysis', 'ලාභ විශ්ලේෂණය', 'jobs'],
  [1, 16, 'Reports & dashboard', 'වාර්තා හා සාරාංශය', 'reports', 'main'],
]
// Coordinates correspond to x = 130, 430, 730 and y = 50 + 110 * row.
const paths = [
  'M430 82V128',
  'M430 192V238',
  'M330 160H130V238',
  'M430 302V348',
  'M430 412V458',
  'M430 522V568',
  'M430 632V678',
  'M530 710H628',
  'M730 678V380H532',
  'M430 742V788',
  'M505 742V764H730V788',
  'M430 852V898',
  'M130 302V930H328',
  'M530 930H628',
  'M430 962V1008',
  'M430 1072V1110H130V1118',
  'M430 1072V1118',
  'M430 1072V1110H730V1118',
  'M130 1182V1220H430',
  'M730 1182V1220H430',
  'M430 1182V1228',
  'M430 1292V1338',
  'M330 1260H130V1338',
  'M830 930H844V1370H532',
  'M430 1402V1448',
  'M430 1512V1558',
  'M530 1590H628',
  'M730 1558V1480H532',
  'M430 1622V1668',
  'M130 1402V1668',
  'M330 1370H277V1700H232',
  'M130 1732V1810H328',
  'M430 1732V1778',
]
const labels = [
  [269, 160, 'No', 'නැහැ'],
  [430, 215, 'Yes', 'ඔව්'],
  [580, 710, 'Revise', 'වෙනස් කරන්න'],
  [430, 765, 'Approved', 'අනුමතයි'],
  [610, 764, 'Rejected', 'ප්‍රතික්ෂේපයි'],
  [580, 1590, 'Yes', 'ඔව්'],
  [430, 1645, 'No', 'නැහැ'],
]

export async function GET() {
  const user = await getCurrentUser()
  if (user?.role !== 'admin') return NextResponse.json({ error: 'Admin only' }, { status: 403 })
  return NextResponse.json(
    { topics, flows, chart: { nodes: map, paths, labels } },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
