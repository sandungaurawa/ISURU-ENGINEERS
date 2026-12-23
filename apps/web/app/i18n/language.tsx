'use client'

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react'

export type UiLanguage = 'si' | 'en'
import { toolPages } from '@/lib/tools'

const translations: Record<string, string> = {
  ...Object.fromEntries(toolPages.map(([,en,si])=>[en,si])),
  'Tool Management': 'උපකරණ කළමනාකරණය',
  'Letterhead could not load. Please retry printing.': 'ලිපි ශීර්ෂය ලබාගත නොහැක. නැවත මුද්‍රණය කිරීමට උත්සාහ කරන්න.',
  'Customers & jobs': 'පාරිභෝගිකයන් සහ වැඩ',
  'Customers & jobs dashboard':'පාරිභෝගික සහ වැඩ සාරාංශය',
  'Inventory dashboard':'තොග සාරාංශය',
  'Finance dashboard':'මූල්‍ය සාරාංශය',
  'My Stock':'මගේ තොගය',
  'Add Stock':'තොග එකතු කරන්න',
  'Use Materials':'ද්‍රව්‍ය භාවිතය සඳහා',
  'Material Catalogue':'ද්‍රව්‍ය නාමාවලිය',
  'History & Reports':'ඉතිහාසය හා වාර්තා',
  'Materials & inventory': 'ද්‍රව්‍ය සහ තොග',
  'Finance & operations': 'මූල්‍ය සහ මෙහෙයුම්',
  Analytics: 'විශ්ලේෂණ',
  System: 'පද්ධතිය',
  'Search menu': 'මෙනුවේ සොයන්න',
  'Clear search': 'සෙවුම මකන්න',
  'No matching pages': 'ගැළපෙන පිටු නැහැ',
  'QUICK ACCESS': 'ඉක්මන් ප්‍රවේශය',
  'ALL PAGES': 'සියලු පිටු',
  Pin: 'ඉහළට අමුණන්න',
  Unpin: 'ඇමුණුම ඉවත් කරන්න',
  'MAIN MENU': 'ප්‍රධාන මෙනුව',
  'CUSTOMER & JOBS': 'පාරිභෝගිකයන් සහ වැඩ',
  'MATERIALS & INVENTORY': 'ද්‍රව්‍ය සහ තොග',
  'FINANCE & OPERATIONS': 'මූල්‍ය සහ මෙහෙයුම්',
  ANALYTICS: 'විශ්ලේෂණ',
  SYSTEM: 'පද්ධතිය',
  'Workshop requests': 'වැඩපළ ඉල්ලීම්',
  'My records': 'මගේ වාර්තා',
  Dashboard: 'උපකරණ පුවරුව',
  'User Guide': 'පරිශීලක මාර්ගෝපදේශය',
  'User Management': 'පරිශීලක කළමනාකරණය',
  'Audit Log': 'විගණන සටහන්',
  'Account, material, stock and job activity': 'ගිණුම්, ද්‍රව්‍ය, තොග සහ වැඩ ඇණවුම් පිළිබඳ ක්‍රියාකාරකම්',
  'All actions': 'සියලු ක්‍රියා',
  'Performed by': 'ක්‍රියාව කළේ',
  'Affected record': 'අදාළ සටහන',
  'User login': 'පරිශීලක පිවිසුම',
  'Password changed': 'මුරපදය වෙනස් කළා',
  'Material created': 'ද්‍රව්‍යයක් එක් කළා',
  'Material edited': 'ද්‍රව්‍ය විස්තර වෙනස් කළා',
  'Material deleted': 'ද්‍රව්‍යයක් මැකුවා',
  'Material deactivated': 'ද්‍රව්‍යයක් අක්‍රිය කළා',
  'Material reactivated': 'ද්‍රව්‍යයක් නැවත සක්‍රිය කළා',
  'Stock adjustment': 'තොග සංශෝධනය',
  'Stock movement': 'තොග ප්‍රමාණයේ වෙනස',
  'View details': 'විස්තර බලන්න',
  Field: 'ක්ෂේත්‍රය',
  'Old value': 'පෙර අගය',
  'New value': 'නව අගය',
  'Not set': 'සකසා නැහැ',
  'No matching events.': 'ගැළපෙන සටහන් නැහැ.',
  'Apply the workshop audit migration first.': 'පළමුව විගණන සටහන් සඳහා SQL යාවත්කාලීනය ක්‍රියාත්මක කරන්න.',
  Admin: 'පරිපාලක',
  Action: 'ක්‍රියාව',
  Refresh: 'යාවත්කාලීන කරන්න',
  'Loading...': 'පූරණය වෙමින්...',
  'Admin password resets and account deletions': 'පරිපාලකයන් සිදු කළ මුරපද යළි සැකසීම් සහ ගිණුම් මැකීම්',
  'Time (Sri Lanka)': 'වේලාව (ශ්‍රී ලංකාව)',
  'Affected user': 'අදාළ පරිශීලකයා',
  'Password reset': 'මුරපදය යළි සැකසුවා',
  'Account deleted': 'ගිණුම මැකුවා',
  'No account events yet.': 'තවමත් ගිණුම් සටහන් නැහැ.',
  'Load older entries': 'පැරණි සටහන් බලන්න',
  'Could not load the audit log. Please try again.': 'විගණන සටහන් ලබාගත නොහැක. නැවත උත්සාහ කරන්න.',
  Customers: 'පාරිභෝගිකයන්',
  Products: 'නිෂ්පාදන',
  Quotations: 'මිල ගණන්',
  'Job Types': 'වැඩ වර්ග',
  'Search quotations': 'මිල ගණන් සොයන්න',
  'Search by customer, quotation or job code': 'පාරිභෝගිකයා, මිල ගණන් හෝ වැඩ අංකය අනුව සොයන්න',
  'Search covers the latest 200 quotations.': 'සෙවීම අවසන් මිල ගණන් 200 සඳහායි.',
  'No matching quotations.': 'ගැළපෙන මිල ගණන් නැහැ.',
  'Clear filters': 'පෙරහන් ඉවත් කරන්න',
  'Job type directory': 'වැඩ වර්ග ලැයිස්තුව',
  'Add Job Type': 'වැඩ වර්ගයක් එක් කරන්න',
  'Manage the types of fabrication and repair work handled by the workshop.': 'වැඩපොළේ නිෂ්පාදන සහ අලුත්වැඩියා වැඩ වර්ග සකසන්න.',
  'Material Categories': 'ද්‍රව්‍ය කාණ්ඩ',
  'Standard Material Sizes': 'සම්මත ද්‍රව්‍ය ප්‍රමාණ',
  Materials: 'ද්‍රව්‍ය',
  'Material Receipts': 'ද්‍රව්‍ය ලැබීම්',
  Inventory: 'තොගය',
  'Material Reservations': 'ද්‍රව්‍ය වෙන්කිරීම්',
  'Material Issue': 'ද්‍රව්‍ය නිකුත් කිරීම',
  'Material Cutting & Offcuts': 'ද්‍රව්‍ය කැපීම සහ ඉතිරි කැබලි',
  'Material Usage': 'ද්‍රව්‍ය භාවිතය',
  'Material Returns': 'ද්‍රව්‍ය ආපසු භාරදීම්',
  'Scrap Management': 'අබලි ද්‍රව්‍ය කළමනාකරණය',
  'Labour & Workers': 'ශ්‍රමය සහ සේවකයන්',
  Expenses: 'වියදම්',
  'Invoices & Payments': 'ඉන්වොයිසි සහ ගෙවීම්',
  Suppliers: 'සැපයුම්කරුවන්',
  Reports: 'වාර්තා',
  Settings: 'සැකසුම්',
  Logout: 'ඉවත් වන්න',
  'Close sidebar': 'පැති මෙනුව වසන්න',
  'Open sidebar': 'පැති මෙනුව විවෘත කරන්න',
  'Fabrication Management System': 'ලෝහ වැඩ කළමනාකරණ පද්ධතිය',
  Language: 'භාෂාව',
  admin: 'පරිපාලක',
  manager: 'කළමනාකරු',
  staff: 'කාර්ය මණ්ඩලය',
  'Total Sales': 'මුළු විකුණුම්',
  'Open workshop jobs': 'විවෘත වැඩ ඇණවුම්',
  'Active customers': 'ක්‍රියාකාරී පාරිභෝගිකයන්',
  'Active materials': 'ක්‍රියාකාරී ද්‍රව්‍ය',
  'Workshop activity': 'වැඩපොළ ක්‍රියාකාරකම්',
  'Live counts from your active customers, materials, and open workshop jobs.':
    'ක්‍රියාකාරී පාරිභෝගිකයන්, ද්‍රව්‍ය සහ විවෘත වැඩ ඇණවුම්වල සජීවී ගණන්.',
  'Unable to load dashboard summary.':
    'උපකරණ පුවරුවේ සාරාංශය පූරණය කළ නොහැක.',
  'Prepare workshop estimates and convert approved quotations into jobs.':
    'වැඩපොළ ඇස්තමේන්තු සකස් කර අනුමත මිල ගණන් වැඩ ඇණවුම් බවට පරිවර්තනය කරන්න.',
  'New quotation': 'නව මිල ගණනක්',
  'Quotation register': 'මිල ගණන් ලේඛනය',
  'quotation(s)': 'මිල ගණන්',
  'Loading quotations...': 'මිල ගණන් පූරණය වෙමින්...',
  'No quotations have been created yet.': 'තවම මිල ගණන් සාදා නැත.',
  Quotation: 'මිල ගණන',
  'Job type': 'වැඩ වර්ගය',
  'Valid until': 'වලංගු දිනය',
  Print: 'මුද්‍රණය',
  'Prepared for': 'ලබන්නා',
  'Unit price': 'ඒකක මිල',
  'Customer acceptance': 'පාරිභෝගික එකඟතාව',
  MATERIAL: 'ද්‍රව්‍ය',
  LABOUR: 'ශ්‍රමය',
  SERVICE: 'සේවාව',
  OTHER: 'වෙනත්',
  'Total (LKR)': 'එකතුව (LKR)',
  DRAFT: 'කෙටුම්පත',
  SENT: 'යවා ඇත',
  APPROVED: 'අනුමතයි',
  REJECTED: 'ප්‍රතික්ෂේපයි',
  EXPIRED: 'කල් ඉකුත් වී ඇත',
  CONVERTED: 'වැඩ ඇණවුමක් කළා',
  'Job created': 'වැඩ ඇණවුම සාදා ඇත',
  'Mark sent': 'යැවූ ලෙස සලකුණු කරන්න',
  Approve: 'අනුමත කරන්න',
  Reject: 'ප්‍රතික්ෂේප කරන්න',
  'Create job': 'වැඩ ඇණවුම සාදන්න',
  'To create a quotation, add an active customer and a job type first.':
    'මිල ගණනක් සෑදීමට පෙර ක්‍රියාකාරී පාරිභෝගිකයෙකු සහ වැඩ වර්ගයක් එක් කරන්න.',
  'Go to customers': 'පාරිභෝගිකයන් වෙත යන්න',
  'Go to job types': 'වැඩ වර්ග වෙත යන්න',
  'Create workshop quotation': 'වැඩපොළ මිල ගණනක් සාදන්න',
  'Prices are recorded in Sri Lankan rupees (LKR).':
    'මිල ගණන් ශ්‍රී ලංකා රුපියල් (LKR) වලින් සටහන් වේ.',
  'Quotation title *': 'මිල ගණනේ මාතෘකාව *',
  'Quotation lines': 'මිල ගණනේ අයිතම',
  'Add line': 'අයිතමයක් එක් කරන්න',
  'Line description': 'අයිතම විස්තරය',
  'Line type': 'අයිතම වර්ගය',
  Quantity: 'ප්‍රමාණය',
  Unit: 'ඒකකය',
  'Unit price LKR': 'ඒකක මිල LKR',
  'Remove line': 'අයිතමය ඉවත් කරන්න',
  Material: 'ද්‍රව්‍ය',
  Labour: 'ශ්‍රමය',
  Service: 'සේවාව',
  Other: 'වෙනත්',
  'Discount (LKR)': 'වට්ටම (LKR)',
  Subtotal: 'උප එකතුව',
  Total: 'මුළු එකතුව',
  'Save quotation': 'මිල ගණන සුරකින්න',
  'Quotation created successfully.': 'මිල ගණන සාර්ථකව සාදන ලදී.',
  'Quotation status updated.': 'මිල ගණනේ තත්ත්වය යාවත්කාලීන කරන ලදී.',
  'Quotation converted into a workshop job.':
    'මිල ගණන වැඩපොළ වැඩ ඇණවුමක් බවට පරිවර්තනය කරන ලදී.',
  'Failed to load quotations. Apply the workshop quotations migration first.':
    'මිල ගණන් පූරණය අසාර්ථකයි. පළමුව මිල ගණන් migration එක යොදන්න.',
  'Unable to create quotation.': 'මිල ගණන සෑදිය නොහැක.',
  'Unable to update quotation.': 'මිල ගණන යාවත්කාලීන කළ නොහැක.',
  'Unable to load customers.': 'පාරිභෝගිකයන් පූරණය කළ නොහැක.',
  'Unable to load job types.': 'වැඩ වර්ග පූරණය කළ නොහැක.',
  'Unable to load quotations.': 'මිල ගණන් පූරණය කළ නොහැක.',
  'Invalid quotation details.': 'මිල ගණනේ විස්තර වලංගු නැත.',
  'Title must be between 2 and 150 characters.':
    'මාතෘකාව අක්ෂර 2ත් 150ත් අතර විය යුතුය.',
  'Select a valid customer and job type.':
    'වලංගු පාරිභෝගිකයෙකු සහ වැඩ වර්ගයක් තෝරන්න.',
  'Enter a valid quotation expiry date.':
    'වලංගු මිල ගණන් කල් ඉකුත් වන දිනයක් ඇතුළත් කරන්න.',
  'Add between 1 and 100 quotation lines.':
    'මිල ගණන් අයිතම 1ත් 100ත් අතර එක් කරන්න.',
  'Quotation line details are invalid.':
    'මිල ගණන් අයිතමයේ විස්තර වලංගු නැත.',
  'Check the description, type, quantity and unit price on each line.':
    'එක් එක් අයිතමයේ විස්තරය, වර්ගය, ප්‍රමාණය සහ ඒකක මිල පරීක්ෂා කරන්න.',
  'Description or notes exceed the allowed length.':
    'විස්තරය හෝ සටහන් අවසර ලත් දිග ඉක්මවා ඇත.',
  'Quotation subtotal exceeds the supported LKR limit.':
    'මිල ගණනේ උප එකතුව අවසර ලත් LKR සීමාව ඉක්මවා ඇත.',
  'Discount must be between zero and the quotation subtotal.':
    'වට්ටම ශූන්‍යයත් මිල ගණනේ උප එකතුවත් අතර විය යුතුය.',
  'Unable to validate quotation materials.':
    'මිල ගණනේ ද්‍රව්‍ය වලංගුදැයි පරීක්ෂා කළ නොහැක.',
  'One or more selected materials are inactive or unavailable.':
    'තෝරාගත් ද්‍රව්‍ය එකක් හෝ කිහිපයක් අක්‍රිය හෝ ලබාගත නොහැක.',
  'Failed to save quotation. Confirm the migration is applied and the selected customer/job type is active.':
    'මිල ගණන සුරැකිය නොහැක. Migration එක යොදා ඇතිද සහ තෝරාගත් පාරිභෝගිකයා/වැඩ වර්ගය ක්‍රියාකාරීද තහවුරු කරන්න.',
  'A valid quotation ID is required.': 'වලංගු මිල ගණන් ID එකක් අවශ්‍යය.',
  'Only an approved quotation can be converted to a job.':
    'අනුමත මිල ගණනක් පමණක් වැඩ ඇණවුමක් බවට පරිවර්තනය කළ හැක.',
  'Quotation not found.': 'මිල ගණන හමු නොවීය.',
  'Select a valid quotation status.': 'වලංගු මිල ගණන් තත්ත්වයක් තෝරන්න.',
  'That quotation status transition is not allowed.':
    'එම මිල ගණන් තත්ත්ව වෙනස් කිරීම අවසර නැත.',
  'An expired quotation cannot be approved.':
    'කල් ඉකුත් වූ මිල ගණනක් අනුමත කළ නොහැක.',
  'Only a quotation past its validity date can be marked expired.':
    'වලංගු දිනය පසු වූ මිල ගණනක් පමණක් කල් ඉකුත් වූ ලෙස සලකුණු කළ හැක.',
  'Quotation status changed in another request. Reload and try again.':
    'වෙනත් ඉල්ලීමකින් මිල ගණනේ තත්ත්වය වෙනස් කර ඇත. නැවත පූරණය කර උත්සාහ කරන්න.',
  'Record workshop costs, link them to jobs or suppliers, and track payments.':
    'වැඩපොළ වියදම් සටහන් කර, වැඩ ඇණවුම් හෝ සැපයුම්කරුවන්ට සම්බන්ධ කර, ගෙවීම් අනුගමනය කරන්න.',
  'Record expense': 'වියදමක් සටහන් කරන්න',
  'Recorded expenses': 'සටහන් කළ වියදම්',
  'Outstanding amount': 'ගෙවීමට ඉතිරි මුදල',
  'Expense register': 'වියදම් ලේඛනය',
  'expense(s)': 'වියදම්',
  'Loading expenses...': 'වියදම් පූරණය වෙමින්...',
  'No expenses have been recorded yet.': 'තවම වියදම් සටහන් කර නැත.',
  Expense: 'වියදම',
  Category: 'කාණ්ඩය',
  Date: 'දිනය',
  'Job / Supplier': 'වැඩ ඇණවුම / සැපයුම්කරු',
  'Amount (LKR)': 'මුදල (LKR)',
  'Payment status': 'ගෙවීම් තත්ත්වය',
  'Paid': 'ගෙවා ඇත',
  'Payment history': 'ගෙවීම් ඉතිහාසය',
  'Record payment': 'ගෙවීමක් සටහන් කරන්න',
  'Record workshop expense': 'වැඩපොළ වියදමක් සටහන් කරන්න',
  'Description *': 'විස්තරය *',
  'Category *': 'කාණ්ඩය *',
  'Expense date *': 'වියදම් දිනය *',
  'Supplier': 'සැපයුම්කරු',
  'No supplier': 'සැපයුම්කරුවෙකු නැත',
  'Workshop job': 'වැඩපොළ වැඩ ඇණවුම',
  'No job': 'වැඩ ඇණවුමක් නැත',
  'Reference number': 'යොමු අංකය',
  'Save expense': 'වියදම සුරකින්න',
  'Record expense payment': 'වියදම් ගෙවීමක් සටහන් කරන්න',
  'Outstanding': 'ගෙවීමට ඉතිරි',
  'Payment amount (LKR) *': 'ගෙවීම් මුදල (LKR) *',
  'Payment date *': 'ගෙවීම් දිනය *',
  'Payment method *': 'ගෙවීම් ක්‍රමය *',
  MATERIALS: 'ද්‍රව්‍ය',
  TRANSPORT: 'ප්‍රවාහනය',
  UTILITIES: 'උපයෝගිතා',
  WAGES: 'වැටුප්',
  RENT: 'කුලිය',
  MAINTENANCE: 'නඩත්තුව',
  UNPAID: 'ගෙවා නැත',
  PARTIAL: 'අර්ධ වශයෙන් ගෙවා ඇත',
  PAID: 'සම්පූර්ණයෙන් ගෙවා ඇත',
  CASH: 'මුදල්',
  BANK_TRANSFER: 'බැංකු හුවමාරුව',
  Cash: 'මුදල්',
  'Bank Transfer': 'බැංකු හුවමාරුව',
  'Bank Accounts': 'බැංකු ගිණුම්',
  'Bank transfer details': 'මුදල් බැර කළ යුතු ගිණුමේ විස්තර',
  'Print bank details': 'බැංකු විස්තර මුද්‍රණය කරන්න',
  'Receiving bank account': 'මුදල් බැර කළ යුතු බැංකු ගිණුම',
  'Print without bank details': 'බැංකු විස්තර නැතිව මුද්‍රණය කරන්න',
  'Use this transfer reference': 'මුදල් හුවමාරුවේ යොමු අංකය ලෙස මෙය යොදන්න',
  'No active accounts. Add one in Bank Accounts.': 'සක්‍රිය ගිණුම් නැහැ. බැංකු ගිණුම් යටතේ ගිණුමක් එක් කරන්න.',
  'Bank account': 'බැංකු ගිණුම',
  'Bank name': 'බැංකුවේ නම',
  Branch: 'ශාඛාව',
  'Account holder': 'ගිණුම් හිමියා',
  'Account number': 'ගිණුම් අංකය',
  'Add bank account': 'බැංකු ගිණුමක් එක් කරන්න',
  'Select bank account': 'බැංකු ගිණුම තෝරන්න',
  'No bank accounts available.': 'බැංකු ගිණුම් නැහැ.',
  'Save your first bank account to print transfer details on quotations and unpaid invoices.':
    'මිල ගණන් සහ ගෙවීමට ඉතිරි ඉන්වොයිසිවල බැංකු විස්තර මුද්‍රණය කිරීමට පළමු ගිණුම සුරකින්න.',
  'Show number': 'අංකය පෙන්වන්න',
  'Hide number': 'අංකය සඟවන්න',
  'Ask an admin to add an active account in Bank Accounts.': 'බැංකු ගිණුම් යටතේ සක්‍රිය ගිණුමක් එක් කිරීමට පරිපාලකගෙන් ඉල්ලන්න.',
  'This bank account already exists.': 'මේ බැංකු ගිණුම දැනටමත් තිබේ.',
  'Invalid account details.': 'ගිණුම් විස්තර පරීක්ෂා කරන්න.',
  'Cannot load bank accounts.': 'බැංකු ගිණුම් ලබාගත නොහැක.',
  'Cannot save bank account.': 'බැංකු ගිණුම සුරැකිය නොහැක.',
  'Cannot update bank account.': 'බැංකු ගිණුම යාවත්කාලීන කළ නොහැක.',
  'Select an active bank account.': 'සක්‍රිය බැංකු ගිණුමක් තෝරන්න.',
  Save: 'සුරකින්න',
  CARD: 'කාඩ්පත',
  CHEQUE: 'චෙක්පත',
  'Expense recorded successfully.': 'වියදම සාර්ථකව සටහන් කළා.',
  'Payment recorded successfully.': 'ගෙවීම සාර්ථකව සටහන් කළා.',
  'Unable to load expenses.': 'වියදම් පූරණය කළ නොහැක.',
  'Unable to save expense.': 'වියදම සුරැකිය නොහැක.',
  'Unable to record payment.': 'ගෙවීම සටහන් කළ නොහැක.',
  'Failed to record expense payment.': 'වියදම් ගෙවීම සටහන් කළ නොහැක.',
  'Failed to create expense.': 'වියදමක් සෑදිය නොහැක.',
  'Failed to load expenses. Apply the workshop expenses migration first.':
    'වියදම් පූරණය අසාර්ථකයි. පළමුව workshop expenses migration එක යොදන්න.',
  'Invalid expense details.': 'වියදමේ විස්තර වලංගු නැත.',
  'Description must be between 2 and 500 characters.':
    'විස්තරය අක්ෂර 2ත් 500ත් අතර විය යුතුය.',
  'Select a valid expense category.': 'වලංගු වියදම් කාණ්ඩයක් තෝරන්න.',
  'Enter a valid positive LKR amount and expense date.':
    'වලංගු ධන LKR මුදලක් සහ වියදම් දිනයක් ඇතුළත් කරන්න.',
  'A valid expense ID is required.': 'වලංගු වියදම් ID එකක් අවශ්‍යය.',
  'Enter a valid payment amount and date.':
    'වලංගු ගෙවීම් මුදලක් සහ දිනයක් ඇතුළත් කරන්න.',
  'Select a valid payment method.': 'වලංගු ගෙවීම් ක්‍රමයක් තෝරන්න.',
  'Payment reference or notes exceed the allowed length.':
    'ගෙවීම් යොමුව හෝ සටහන් අවසර ලත් දිග ඉක්මවා ඇත.',
  'Reference or notes exceed the allowed length.':
    'යොමු අංකය හෝ සටහන් අවසර ලත් දිග ඉක්මවා ඇත.',
  'Expense payment recorded.': 'වියදම් ගෙවීම සටහන් කරන ලදී.',
  'Expense recorded.': 'වියදම සටහන් කරන ලදී.',
  'You do not have permission to manage expenses.':
    'වියදම් කළමනාකරණය කිරීමට ඔබට අවසර නැත.',
  'Payment exceeds the outstanding expense amount':
    'ගෙවීම් මුදල ඉතිරි වියදම් මුදල ඉක්මවා ඇත.',
  'Expense not found': 'වියදම හමු නොවීය.',
  'Expense amount is invalid': 'වියදම් මුදල වලංගු නැත.',
  'Manage daily-wage workers, attendance, advances and monthly payroll.':
    'දෛනික වැටුප් සේවකයන්, පැමිණීම, අත්තිකාරම් සහ මාසික වැටුප් කළමනාකරණය කරන්න.',
  'Add worker': 'සේවකයෙකු එක් කරන්න',
  'Record attendance': 'පැමිණීම සටහන් කරන්න',
  'Record advance': 'අත්තිකාරමක් සටහන් කරන්න',
  'Customer advances': 'පාරිභෝගික අත්තිකාරම්',
  'Available advance': 'භාවිතයට ඇති අත්තිකාරම',
  'Applied on issue': 'ඉන්වොයිසිය නිකුත් කරන විට අඩු කරන මුදල',
  'Advance paid': 'ගෙවූ අත්තිකාරම',
  'Other payments': 'වෙනත් ගෙවීම්',
  'This job has unapplied customer advances.': 'මේ වැඩ ඇණවුමට ඉන්වොයිසියෙන් අඩු නොකළ අත්තිකාරම් තිබේ.',
  'Advance receipt': 'අත්තිකාරම් ලදුපත',
  'Print receipt': 'ලදුපත මුද්‍රණය කරන්න',
  'Estimated balance': 'ඇස්තමේන්තුවේ ඉතිරිය',
  'Search job code or title': 'වැඩ කේතය හෝ මාතෘකාව සොයන්න',
  'Advance saved.': 'අත්තිකාරම සටහන් කළා.',
  'Invoice already issued. Use Record payment.': 'ඉන්වොයිසිය නිකුත් කර ඇත. ගෙවීම එහි සටහන් කරන්න.',
  'Unable to load advances.': 'අත්තිකාරම් ලබාගත නොහැක.',
  'Check advance details.': 'අත්තිකාරම් විස්තර පරීක්ෂා කරන්න.',
  'Apply the customer advances migration first.': 'පළමුව පාරිභෝගික අත්තිකාරම් සඳහා SQL යාවත්කාලීනය ක්‍රියාත්මක කරන්න.',
  'Advances cannot exceed the job estimate.': 'අත්තිකාරම් එකතුව වැඩ ඇස්තමේන්තුව ඉක්මවිය නොහැක.',
  'Active workers': 'ක්‍රියාකාරී සේවකයන්',
  'Unallocated advances': 'වැටුපෙන් අඩු නොකළ අත්තිකාරම්',
  'Payroll still due': 'ගෙවීමට ඉතිරි වැටුප්',
  Workers: 'සේවකයන්',
  Attendance: 'පැමිණීම',
  Advances: 'අත්තිකාරම්',
  Payroll: 'වැටුප් ගෙවීම්',
  'Payroll month': 'වැටුප් මාසය',
  'Generate payroll': 'වැටුප් ගණනය සාදන්න',
  'Payroll locks attendance for the selected month. Advances are deducted in date order and unused balances carry forward.':
    'තෝරාගත් මාසයේ වැටීම් ගණනය කළ පසු පැමිණීම වෙනස් කළ නොහැක. අත්තිකාරම් දිනය අනුව අඩු කර ඉතිරි ශේෂය ඉදිරි මාසයට ගෙන යයි.',
  'Worker register': 'සේවක ලේඛනය',
  'No workers have been recorded yet.': 'තවම සේවකයන් සටහන් කර නැත.',
  Worker: 'සේවකයා',
  'Daily wage (LKR)': 'දිනක වැටුප (LKR)',
  'Attendance register': 'පැමිණීමේ ලේඛනය',
  'Edit attendance': 'පැමිණීම සංස්කරණය',
  'No attendance has been recorded yet.': 'තවම පැමිණීම සටහන් කර නැත.',
  'Paid days': 'ගෙවිය යුතු දින',
  'Earned (LKR)': 'ඉපැයූ මුදල (LKR)',
  'Worker advances': 'සේවක අත්තිකාරම්',
  'No worker advances have been recorded yet.': 'තවම සේවක අත්තිකාරම් සටහන් කර නැත.',
  'Allocated (LKR)': 'වැටුපෙන් අඩු කළ (LKR)',
  'Remaining (LKR)': 'ඉතිරි (LKR)',
  'Payment method': 'ගෙවීම් ක්‍රමය',
  Gross: 'දළ වැටුප',
  'Gross (LKR)': 'දළ වැටුප (LKR)',
  'Advance deduction': 'අත්තිකාරම් අඩුකිරීම',
  'Net payable': 'ශුද්ධ ගෙවිය යුතු',
  'No payroll has been generated yet.': 'තවම වැටුප් ගණනයක් සාදා නැත.',
  'Loading labour records...': 'ශ්‍රම වාර්තා පූරණය වෙමින්...',
  'Edit worker': 'සේවක විස්තර සංස්කරණය',
  'Worker name *': 'සේවක නම *',
  'Worker is active': 'සේවකයා ක්‍රියාකාරීයි',
  'Save changes': 'වෙනස්කම් සුරකින්න',
  'Select worker': 'සේවකයෙකු තෝරන්න',
  'Work date *': 'වැඩ කළ දිනය *',
  'Paid days *': 'ගෙවිය යුතු දින *',
  'Full day': 'සම්පූර්ණ දවස',
  'Half day': 'අර්ධ දවස',
  'Save attendance': 'පැමිණීම සුරකින්න',
  'Advance date *': 'අත්තිකාරම් දිනය *',
  'Amount (LKR) *': 'මුදල (LKR) *',
  'Advances are deducted from the next generated payroll, oldest first.':
    'අත්තිකාරම් ඊළඟ වැටුප් ගණනයෙන් පැරණිම දිනයේ සිට අඩු කරනු ලැබේ.',
  'Save advance': 'අත්තිකාරම සුරකින්න',
  'Record payroll payment': 'වැටුප් ගෙවීම සටහන් කරන්න',
  'Worker created successfully.': 'සේවකයා සාර්ථකව එක් කරන ලදී.',
  'Worker details updated successfully.': 'සේවක විස්තර සාර්ථකව යාවත්කාලීන කරන ලදී.',
  'Attendance recorded successfully.': 'පැමිණීම සාර්ථකව සටහන් කරන ලදී.',
  'Attendance updated successfully.': 'පැමිණීම සාර්ථකව යාවත්කාලීන කරන ලදී.',
  'Worker advance recorded successfully.': 'සේවක අත්තිකාරම සාර්ථකව සටහන් කරන ලදී.',
  'Payroll generated successfully.': 'වැටුප් ගණනය සාර්ථකව සාදන ලදී.',
  'Payroll payment recorded successfully.': 'වැටුප් ගෙවීම සාර්ථකව සටහන් කරන ලදී.',
  'Failed to save worker details.': 'සේවක විස්තර සුරැකිය නොහැක.',
  'Failed to record attendance.': 'පැමිණීම සටහන් කළ නොහැක.',
  'Failed to record worker advance.': 'සේවක අත්තිකාරම සටහන් කළ නොහැක.',
  'Failed to generate payroll.': 'වැටුප් ගණනය සෑදිය නොහැක.',
  'Failed to record payroll payment.': 'වැටුප් ගෙවීම සටහන් කළ නොහැක.',
  'Failed to load labour records. Apply the workshop labour and payroll migration first.':
    'ශ්‍රම වාර්තා පූරණය අසාර්ථකයි. පළමුව workshop labour and payroll migration එක යොදන්න.',
  'Unable to load labour records.': 'ශ්‍රම වාර්තා පූරණය කළ නොහැක.',
  'Unable to save labour records.': 'ශ්‍රම වාර්තා සුරැකිය නොහැක.',
  'You do not have permission to manage labour and payroll.':
    'ශ්‍රමය සහ වැටුප් කළමනාකරණය කිරීමට ඔබට අවසර නැත.',
  'You do not have permission to view labour and payroll.':
    'ශ්‍රම සහ වැටුප් තොරතුරු බැලීමට ඔබට අවසර නැත.',
  'Invalid labour request.': 'ශ්‍රම ඉල්ලීම වලංගු නැත.',
  'Check the worker name, daily wage and contact details.':
    'සේවක නම, දිනක වැටුප සහ සම්බන්ධතා විස්තර පරීක්ෂා කරන්න.',
  'Select a valid worker and status.': 'වලංගු සේවකයෙකු සහ තත්ත්වයක් තෝරන්න.',
  'Check the worker, work date and paid day value.':
    'සේවකයා, වැඩ කළ දිනය සහ ගෙවිය යුතු දින ගණන පරීක්ෂා කරන්න.',
  'Check the worker advance details.': 'සේවක අත්තිකාරම් විස්තර පරීක්ෂා කරන්න.',
  'Select a valid payroll month.': 'වලංගු වැටුප් මාසයක් තෝරන්න.',
  'Select a complete calendar month.': 'සම්පූර්ණ දින දර්ශන මාසයක් තෝරන්න.',
  'Check the payroll payment details.': 'වැටුප් ගෙවීමේ විස්තර පරීක්ෂා කරන්න.',
  'Unsupported labour action.': 'සහාය නොදක්වන ශ්‍රම ක්‍රියාවකි.',
  'Check the submitted details and related records.':
    'ඇතුළත් කළ විස්තර සහ අදාළ වාර්තා පරීක්ෂා කරන්න.',
  'Payroll for that month has already been generated.':
    'එම මාසය සඳහා වැටුප් ගණනය දැනටමත් සාදා ඇත.',
  'A record with these details already exists.':
    'මෙම විස්තර සහිත වාර්තාවක් දැනටමත් ඇත.',
  'Daily wage must be a positive LKR amount':
    'දිනක වැටුප ශූන්‍යයට වඩා වැඩි LKR මුදලක් විය යුතුය.',
  'Worker not found': 'සේවකයා හමු නොවීය.',
  'Select an active worker': 'ක්‍රියාකාරී සේවකයෙකු තෝරන්න.',
  'Attendance date or paid days are invalid':
    'පැමිණීමේ දිනය හෝ ගෙවිය යුතු දින ගණන වලංගු නැත.',
  'Attendance cannot be changed after payroll is generated':
    'වැටුප් ගණනය සෑදූ පසු පැමිණීම වෙනස් කළ නොහැක.',
  'Advance amount or date is invalid': 'අත්තිකාරම් මුදල හෝ දිනය වලංගු නැත.',
  'An advance cannot be entered into a period already processed for payroll':
    'වැටුප් ගණනය කළ කාලයකට අත්තිකාරමක් පසුව ඇතුළත් කළ නොහැක.',
  'Select a completed calendar month for payroll':
    'වැටුප් සඳහා අවසන් වූ සම්පූර්ණ මාසයක් තෝරන්න.',
  'Payroll periods must be generated in chronological order':
    'වැටුප් කාල පරිච්ඡේද පැරණි සිට අලුත් දක්වා සාදන්න.',
  'No worker attendance exists for the selected payroll month':
    'තෝරාගත් වැටුප් මාසයට පැමිණීමේ වාර්තා නැත.',
  'Payroll line not found': 'වැටුප් පේළිය හමු නොවීය.',
  'Payroll payment amount or date is invalid':
    'වැටුප් ගෙවීමේ මුදල හෝ දිනය වලංගු නැත.',
  OPEN: 'විවෘත',
  'Issue job invoices and track full or partial LKR payments.':
    'වැඩ ඇණවුම් සඳහා ඉන්වොයිසි නිකුත් කර සම්පූර්ණ හෝ කොටස් LKR ගෙවීම් අනුගමනය කරන්න.',
  'Create invoice': 'ඉන්වොයිසියක් සාදන්න',
  Invoices: 'ඉන්වොයිසි',
  'Invoiced amount': 'ඉන්වොයිසි කළ මුදල',
  'Amounts exclude draft and void invoices.': 'මුදල් එකතුවට කෙටුම්පත් සහ අවලංගු කළ ඉන්වොයිසි ඇතුළත් නොවේ.',
  'Totals cover the latest 500 invoices only.': 'එකතුවට අදාළ වන්නේ නවතම ඉන්වොයිසි 500 පමණි.',
  'Load older jobs': 'පැරණි වැඩ ඇණවුම් බලන්න',
  'Use quotation': 'මිල ගණනෙන් පුරවන්න',
  'Unable to load quotation.': 'මිල ගණන ලබාගත නොහැක.',
  'Clear invoice lines and discount to change jobs?': 'වැඩ ඇණවුම වෙනස් කිරීමට ඉන්වොයිසියේ අයිතම සහ වට්ටම ඉවත් කරන්නද?',
  'Replace invoice lines and discount with the quotation?': 'දැනට ඇති අයිතම සහ වට්ටම වෙනුවට මිල ගණනේ අයිතම සහ වට්ටම යොදන්නද?',
  Retry: 'නැවත උත්සාහ කරන්න',
  'Outstanding invoices': 'ගෙවීමට ඉතිරි ඉන්වොයිසි',
  'Invoice register': 'ඉන්වොයිසි ලේඛනය',
  'invoice(s)': 'ඉන්වොයිසි',
  'Loading invoices...': 'ඉන්වොයිසි පූරණය වෙමින්...',
  'No invoices have been created yet.': 'තවම ඉන්වොයිසි සාදා නැත.',
  Invoice: 'ඉන්වොයිසිය',
  'Customer / Job': 'පාරිභෝගිකයා / වැඩ ඇණවුම',
  'Date / Due': 'දිනය / නියමිත දිනය',
  Due: 'ගෙවිය යුතු',
  'Create workshop invoice': 'වැඩපොළ ඉන්වොයිසියක් සාදන්න',
  'Create an invoice from a workshop job. All amounts are in LKR.':
    'වැඩපොළ වැඩ ඇණවුමකින් ඉන්වොයිසියක් සාදන්න. සියලු මුදල් අගයන් LKR වලින්.',
  'Create a non-cancelled workshop job before invoicing.':
    'ඉන්වොයිසියක් සෑදීමට පෙර අවලංගු නොකළ වැඩ ඇණවුමක් සාදන්න.',
  'Go to jobs': 'වැඩ ඇණවුම් වෙත යන්න',
  'Select job': 'වැඩ ඇණවුමක් තෝරන්න',
  'Invoice date *': 'ඉන්වොයිසි දිනය *',
  'Invoice lines': 'ඉන්වොයිසි අයිතම',
  'Save draft invoice': 'ඉන්වොයිසි කෙටුම්පත සුරකින්න',
  ISSUED: 'නිකුත් කර ඇත',
  VOID: 'අවලංගු කළා',
  Issue: 'නිකුත් කරන්න',
  Void: 'අවලංගු කරන්න',
  'Balance due': 'ගෙවීමට ඉතිරි ශේෂය',
  'Invoice date': 'ඉන්වොයිසි දිනය',
  'Bill to': 'බිල්පත යොමු වන්නේ',
  'Invoice created successfully.': 'ඉන්වොයිසිය සාර්ථකව සාදන ලදී.',
  'Invoice issued successfully.': 'ඉන්වොයිසිය සාර්ථකව නිකුත් කරන ලදී.',
  'Invoice voided successfully.': 'ඉන්වොයිසිය සාර්ථකව අවලංගු කරන ලදී.',
  'Invoice payment recorded successfully.': 'ඉන්වොයිසි ගෙවීම සාර්ථකව සටහන් කරන ලදී.',
  'Unable to load invoices.': 'ඉන්වොයිසි පූරණය කළ නොහැක.',
  'Unable to save invoice.': 'ඉන්වොයිසිය සුරැකිය නොහැක.',
  'Unable to update invoice.': 'ඉන්වොයිසිය යාවත්කාලීන කළ නොහැක.',
  'Unable to record invoice payment.': 'ඉන්වොයිසි ගෙවීම සටහන් කළ නොහැක.',
  'Failed to load invoices. Apply the workshop invoices migration first.':
    'ඉන්වොයිසි පූරණය අසාර්ථකයි. පළමුව workshop invoices migration එක යොදන්න.',
  'Failed to create invoice.': 'ඉන්වොයිසිය සෑදීම අසාර්ථකයි.',
  'Failed to issue invoice.': 'ඉන්වොයිසිය නිකුත් කිරීම අසාර්ථකයි.',
  'Failed to record invoice payment.': 'ඉන්වොයිසි ගෙවීම සටහන් කිරීම අසාර්ථකයි.',
  'Failed to void invoice.': 'ඉන්වොයිසිය අවලංගු කිරීම අසාර්ථකයි.',
  'You do not have permission to manage invoices.':
    'ඉන්වොයිසි කළමනාකරණය කිරීමට ඔබට අවසර නැත.',
  'Invalid invoice details.': 'ඉන්වොයිසි විස්තර වලංගු නැත.',
  'A valid invoice ID is required.': 'වලංගු ඉන්වොයිසි ID එකක් අවශ්‍යය.',
  'Select a valid workshop job.': 'වලංගු වැඩපොළ වැඩ ඇණවුමක් තෝරන්න.',
  'Enter valid invoice and due dates.': 'වලංගු ඉන්වොයිසි දිනය සහ නියමිත දිනය ඇතුළත් කරන්න.',
  'Due date cannot be earlier than invoice date.':
    'නියමිත දිනය ඉන්වොයිසි දිනයට පෙර විය නොහැක.',
  'Add between 1 and 100 invoice lines.': 'ඉන්වොයිසි අයිතම 1ත් 100ත් අතර එක් කරන්න.',
  'Invoice line details are invalid.': 'ඉන්වොයිසි අයිතම විස්තර වලංගු නැත.',
  'Check the description, quantity and unit price on each line.':
    'එක් එක් අයිතමයේ විස්තරය, ප්‍රමාණය සහ ඒකක මිල පරීක්ෂා කරන්න.',
  'Invoice subtotal exceeds the supported LKR limit.':
    'ඉන්වොයිසි උප එකතුව අවසර ලත් LKR සීමාව ඉක්මවා ඇත.',
  'Discount must be between zero and the invoice subtotal.':
    'වට්ටම ශූන්‍යයත් ඉන්වොයිසි උප එකතුවත් අතර විය යුතුය.',
  'Notes exceed the allowed length.': 'සටහන් අවසර ලත් දිග ඉක්මවා ඇත.',
  'Invoice amount is invalid': 'ඉන්වොයිසි මුදල වලංගු නැත.',
  'Invoice not found': 'ඉන්වොයිසිය හමු නොවීය.',
  'Select an available, non-cancelled workshop job':
    'ලබාගත හැකි, අවලංගු නොකළ වැඩපොළ වැඩ ඇණවුමක් තෝරන්න.',
  'Only draft invoices can be issued': 'කෙටුම්පත් ඉන්වොයිසි පමණක් නිකුත් කළ හැක.',
  'Invoice total must be greater than zero': 'ඉන්වොයිසි එකතුව ශූන්‍යයට වඩා වැඩි විය යුතුය.',
  'Only issued invoices can receive payments': 'නිකුත් කළ ඉන්වොයිසිවලට පමණක් ගෙවීම් සටහන් කළ හැක.',
  'Payment exceeds the outstanding invoice amount':
    'ගෙවීම් මුදල ඉන්වොයිසියේ ඉතිරි ශේෂය ඉක්මවා ඇත.',
  'Only unpaid draft or issued invoices can be voided':
    'ගෙවීම් නොකළ කෙටුම්පත් හෝ නිකුත් කළ ඉන්වොයිසි පමණක් අවලංගු කළ හැක.',
  'Supplier is inactive or unavailable': 'සැපයුම්කරු අක්‍රිය හෝ ලබාගත නොහැක.',
  'Workshop job is unavailable': 'වැඩපොළ වැඩ ඇණවුම ලබාගත නොහැක.',
  'Live financial and workshop activity for the selected period.':
    'තෝරාගත් කාලසීමාවේ සජීවී මූල්‍ය සහ වැඩපොළ ක්‍රියාකාරකම්.',
  From: 'සිට',
  To: 'දක්වා',
  'Run report': 'වාර්තාව පෙන්වන්න',
  'Loading reports...': 'වාර්තා පූරණය වෙමින්...',
  'Report period': 'වාර්තා කාලසීමාව',
  Invoiced: 'ඉන්වොයිසි කළ',
  'Invoice collections': 'ඉන්වොයිසි ගෙවීම් ලැබීම්',
  'Expenses incurred': 'දරා ඇති වියදම්',
  'Payroll earned': 'උපයාගත් වැටුප්',
  'Material consumed': 'භාවිත කළ ද්‍රව්‍ය',
  'Job details': 'වැඩ විස්තර',
  'Material Usage entries only. Cuts and scrap are excluded.': 'ද්‍රව්‍ය භාවිත සටහන් පමණයි. කැපීම් සහ අබලි ද්‍රව්‍ය ඇතුළත් නැහැ.',
  'Scrap sales': 'අබලි ද්‍රව්‍ය විකුණුම්',
  'units consumed': 'ඒකක භාවිතා කර ඇත',
  'kg sold': 'කිලෝග්‍රෑම් විකුණා ඇත',
  'Monthly activity': 'මාසික ක්‍රියාකාරකම්',
  'Amounts are shown by invoice, expense, material-use and attendance dates; they are not a profit calculation.':
    'මුදල් පෙන්වන්නේ ඉන්වොයිසි, වියදම්, ද්‍රව්‍ය භාවිතය සහ පැමිණීමේ දිනය අනුවයි; මෙය ලාභ ගණනයක් නොවේ.',
  'No activity in this period.': 'මෙම කාලසීමාවේ ක්‍රියාකාරකම් නැත.',
  Month: 'මාසය',
  Transactions: 'ගනුදෙනු',
  'Current jobs by status': 'තත්ත්වය අනුව වත්මන් වැඩ ඇණවුම්',
  'Estimated value (LKR)': 'ඇස්තමේන්තු වටිනාකම (LKR)',
  'Top material consumption': 'වැඩිම භාවිත කළ ද්‍රව්‍ය',
  'Cost (LKR)': 'පිරිවැය (LKR)',
  'No expenses in this period.': 'මෙම කාලසීමාවේ වියදම් නැත.',
  'No workshop jobs have been recorded.': 'වැඩපොළ වැඩ ඇණවුම් තවම සටහන් කර නැත.',
  'No material usage in this period.': 'මෙම කාලසීමාවේ ද්‍රව්‍ය භාවිතයක් නැත.',
  'Cash transactions': 'මුදල් ගනුදෙනු',
  'Expense payments': 'වියදම් ගෙවීම්',
  'Payroll payments': 'වැටුප් ගෙවීම්',
  'You do not have permission to view business reports.':
    'ව්‍යාපාර වාර්තා බැලීමට ඔබට අවසර නැත.',
  'Select a valid report period.': 'වලංගු වාර්තා කාලසීමාවක් තෝරන්න.',
  'Select a valid report period of ten years or less':
    'වසර දහයකට නොවැඩි වලංගු වාර්තා කාලසීමාවක් තෝරන්න.',
  'Failed to load reports. Apply the workshop reports migration first.':
    'වාර්තා පූරණය අසාර්ථකයි. පළමුව workshop reports migration එක යොදන්න.',
  'Unable to load business reports.': 'ව්‍යාපාර වාර්තා පූරණය කළ නොහැක.',
  'Report data is invalid.': 'වාර්තා දත්ත වලංගු නැත.',
  'Manage your account, security and language preferences.':
    'ඔබගේ ගිණුම, ආරක්ෂාව සහ භාෂා මනාප කළමනාකරණය කරන්න.',
  'Account details': 'ගිණුම් විස්තර',
  'Full name': 'සම්පූර්ණ නම',
  Username: 'පරිශීලක නාමය',
  Role: 'භූමිකාව',
  'Language preference': 'භාෂා මනාපය',
  'Choose the language used across the management system.':
    'කළමනාකරණ පද්ධතිය පුරා භාවිතා කරන භාෂාව තෝරන්න.',
  'Change password': 'මුරපදය වෙනස් කරන්න',
  'Use at least 8 characters. Your current password is required.':
    'අවම වශයෙන් අක්ෂර 8ක් භාවිතා කරන්න. වත්මන් මුරපදය අවශ්‍යයි.',
  'Current password': 'වත්මන් මුරපදය',
  'New password': 'නව මුරපදය',
  'Confirm new password': 'නව මුරපදය තහවුරු කරන්න',
  'Update password': 'මුරපදය යාවත්කාලීන කරන්න',
  'Language preference saved.': 'භාෂා මනාපය සුරකින ලදී.',
  'Password changed successfully!': 'මුරපදය සාර්ථකව වෙනස් කරන ලදී!',
  'Unable to change password.': 'මුරපදය වෙනස් කළ නොහැක.',
  'Please login first.': 'කරුණාකර පළමුව පිවිසෙන්න.',
  'Please fill in all password fields.': 'මුරපද ක්ෂේත්‍ර සියල්ල පුරවන්න.',
  'New password must be between 8 and 128 characters.':
    'නව මුරපදය අක්ෂර 8ත් 128ත් අතර විය යුතුය.',
  'New passwords do not match.': 'නව මුරපද ගැළපෙන්නේ නැත.',
  'New password must be different from current password.':
    'නව මුරපදය වත්මන් මුරපදයට වෙනස් විය යුතුය.',
  'Unable to verify your account.': 'ඔබගේ ගිණුම තහවුරු කළ නොහැක.',
  'Current password is incorrect.': 'වත්මන් මුරපදය වැරදියි.',
  'Failed to update password.': 'මුරපදය යාවත්කාලීන කිරීම අසාර්ථකයි.',
  PLANNED: 'සැලසුම් කර ඇත',
  IN_PROGRESS: 'කරගෙන යයි',
  ON_HOLD: 'තාවකාලිකව නවතා ඇත',
  COMPLETED: 'සම්පූර්ණයි',
  CANCELLED: 'අවලංගුයි',
  'Coming soon': 'ඉදිරියේදී',
  'Dashboard Overview': 'උපකරණ පුවරුවේ සාරාංශය',
  'Your business activity and performance summary will appear here.':
    'ඔබේ ව්‍යාපාර ක්‍රියාකාරකම් සහ කාර්යසාධන සාරාංශය මෙහි පෙන්වනු ඇත.',
  'Welcome to your ISURU ENGINEERS management dashboard.':
    'ISURU ENGINEERS කළමනාකරණ උපකරණ පුවරුවට සාදරයෙන් පිළිගනිමු.',
  'Create and manage system user accounts.':
    'පද්ධති පරිශීලක ගිණුම් සාදා කළමනාකරණය කරන්න.',
  'Access Restricted': 'ප්‍රවේශය සීමා කර ඇත',
  'You do not have permission to manage users.':
    'පරිශීලකයන් කළමනාකරණය කිරීමට ඔබට අවසර නැත.',
  'This module is under development.': 'මෙම කොටස සංවර්ධනය වෙමින් පවතී.',
  'Customer contacts and business details for workshop jobs.':
    'වැඩ ඇණවුම් සඳහා පාරිභෝගික සම්බන්ධතා සහ ව්‍යාපාරික විස්තර.',
  'Keep customer contacts and business details together for workshop jobs.':
    'වැඩ ඇණවුම් සඳහා පාරිභෝගික සම්බන්ධතා සහ ව්‍යාපාරික විස්තර එකම තැනක තබාගන්න.',
  'Add Customer': 'පාරිභෝගිකයෙකු එක් කරන්න',
  'Customers shown': 'පෙන්වන පාරිභෝගිකයන්',
  Active: 'ක්‍රියාකාරී',
  Inactive: 'අක්‍රිය',
  'Search name, code, phone or email...':
    'නම, කේතය, දුරකථනය හෝ විද්‍යුත් තැපෑල සොයන්න...',
  'Search customers': 'පාරිභෝගිකයන් සොයන්න',
  'Include inactive customers': 'අක්‍රිය පාරිභෝගිකයන් ඇතුළත් කරන්න',
  'Customer directory': 'පාරිභෝගික ලැයිස්තුව',
  'customer(s) found': 'පාරිභෝගිකයන් හමු විය',
  'Loading customers...': 'පාරිභෝගිකයන් පූරණය වෙමින්...',
  'No customers found': 'පාරිභෝගිකයන් හමු නොවීය',
  'Add a customer or adjust your search.':
    'පාරිභෝගිකයෙකු එක් කරන්න හෝ සෙවුම වෙනස් කරන්න.',
  Customer: 'පාරිභෝගිකයා',
  Type: 'වර්ගය',
  Phone: 'දුරකථනය',
  Email: 'විද්‍යුත් තැපෑල',
  Status: 'තත්ත්වය',
  Actions: 'ක්‍රියා',
  'No customer code': 'පාරිභෝගික කේතයක් නැත',
  Edit: 'සංස්කරණය',
  Deactivate: 'අක්‍රිය කරන්න',
  Activate: 'ක්‍රියාත්මක කරන්න',
  'Edit Customer': 'පාරිභෝගිකයා සංස්කරණය',
  'Add New Customer': 'නව පාරිභෝගිකයෙකු එක් කරන්න',
  'Contact details for workshop customers.':
    'වැඩපොළ පාරිභෝගිකයන්ගේ සම්බන්ධතා විස්තර.',
  Close: 'වසන්න',
  'Customer name *': 'පාරිභෝගික නම *',
  'Customer code': 'පාරිභෝගික කේතය',
  'Optional unique code': 'අත්‍යවශ්‍ය නොවන අනන්‍ය කේතය',
  'Customer type *': 'පාරිභෝගික වර්ගය *',
  Address: 'ලිපිනය',
  Notes: 'සටහන්',
  Cancel: 'අවලංගු කරන්න',
  'Saving...': 'සුරකිමින්...',
  'Save Changes': 'වෙනස්කම් සුරකින්න',
  'Start date': 'ආරම්භක දිනය',
  Description: 'විස්තරය',
  'Estimated amount (LKR)': 'ඇස්තමේන්තු මුදල (LKR)',
  'Customer *': 'පාරිභෝගිකයා *',
  'Job type *': 'වැඩ වර්ගය *',
  'Add at least one active customer and one active job type before creating a job.':
    'වැඩ ඇණවුමක් සෑදීමට පෙර ක්‍රියාකාරී පාරිභෝගිකයෙකු සහ වැඩ වර්ගයක් එක් කරන්න.',
  Individual: 'පුද්ගලික',
  Business: 'ව්‍යාපාරික',
  'Jobs / Projects': 'වැඩ / ව්‍යාපෘති',
  'Track workshop work by customer, job type, dates, status, and estimate.':
    'පාරිභෝගිකයා, වැඩ වර්ගය, දින, තත්ත්වය සහ ඇස්තමේන්තුව අනුව වැඩ සටහන් කරන්න.',
  'Create Job': 'වැඩ ඇණවුමක් සාදන්න',
  'Search job code or title...': 'වැඩ කේතය හෝ මාතෘකාව සොයන්න...',
  'All statuses': 'සියලු තත්ත්ව',
  'Workshop jobs': 'වැඩපොළ වැඩ ඇණවුම්',
  'job(s) found': 'වැඩ ඇණවුම් හමු විය',
  'Loading jobs...': 'වැඩ ඇණවුම් පූරණය වෙමින්...',
  'No jobs found': 'වැඩ ඇණවුම් හමු නොවීය',
  'Create a job or adjust your search and status filter.':
    'වැඩ ඇණවුමක් සාදන්න හෝ සෙවුම සහ තත්ත්ව පෙරහන වෙනස් කරන්න.',
  Job: 'වැඩ ඇණවුම',
  'Due date': 'නියමිත දිනය',
  Estimate: 'ඇස්තමේන්තුව',
  'Create Workshop Job': 'වැඩපොළ වැඩ ඇණවුමක් සාදන්න',
  'Jobs connect customer work to materials and workshop operations.':
    'වැඩ ඇණවුම් පාරිභෝගික වැඩ, ද්‍රව්‍ය සහ වැඩපොළ මෙහෙයුම් සම්බන්ධ කරයි.',
  'Job title *': 'වැඩ මාතෘකාව *',
  'Search jobs': 'වැඩ ඇණවුම් සොයන්න',
  'Select customer': 'පාරිභෝගිකයෙකු තෝරන්න',
  'Select job type': 'වැඩ වර්ගයක් තෝරන්න',
  Planned: 'සැලසුම් කළ',
  'In progress': 'ක්‍රියාත්මක වෙමින්',
  'On hold': 'තාවකාලිකව නවතා ඇත',
  Completed: 'සම්පූර්ණයි',
  Cancelled: 'අවලංගුයි',
  Previous: 'පෙර',
  Next: 'ඊළඟ',

  'වැඩ ඇණවුමකට තොගය වෙන් කර, වෙනත් වැඩකට නිකුත් වීම වළක්වන්න.':
    'Reserve stock for a job and prevent it from being issued to another job.',
  'නව වෙන්කිරීමක්': 'New reservation',
  'වැඩ ඇණවුම *': 'Workshop job *',
  'විවෘත වැඩ ඇණවුමක් තෝරන්න': 'Select an open job',
  'මුලින් සැලසුම් කළ හෝ ක්‍රියාත්මක වැඩ ඇණවුමක් සාදන්න.':
    'Create a planned or in-progress job first.',
  'ද්‍රව්‍ය *': 'Material *',
  'ද්‍රව්‍යයක් තෝරන්න': 'Select a material',
  'පද්ධතියේ තොගය: ': 'System stock: ',
  'කැබලි': 'pieces',
  'වෙන් කරන ප්‍රමාණය (': 'Reservation quantity (',
  'වෙන් කළ යුතු කැබලි තෝරන්න (': 'Select pieces to reserve (',
  ' තෝරා ඇත)': ' selected)',
  'තවත් කැබලි පෙන්වන්න': 'Load more pieces',
  'කැබලි පූරණය වෙමින්...': 'Loading pieces...',
  'වෙන් කළ හැකි කැබලි නොමැත.': 'No pieces are available to reserve.',
  'පෙන්වන්නේ ': 'Showing ',
  ' කැබලි; එක් ද්‍රව්‍ය පේළියකට': ' pieces; up to',
  '500ක් දක්වා තෝරාගත හැක.': '500 can be selected per material line.',
  'පේළිය ඉවත් කරන්න': 'Remove line',
  'ද්‍රව්‍ය පේළියක් එක් කරන්න': 'Add material line',
  සටහන්: 'Notes',
  'සුරකිමින්...': 'Saving...',
  'ද්‍රව්‍ය වෙන් කරන්න': 'Reserve materials',
  'වෙන්කිරීම් ඉතිහාසය': 'Reservation history',
  'පූරණය වෙමින්...': 'Loading...',
  'තවම වෙන්කිරීම් සටහන් කර නැත.': 'No reservations recorded yet.',
  ක්‍රියාකාරී: 'Active',
  අවසන්: 'Closed',
  'නොදන්නා වැඩ ඇණවුම': 'Unknown job',
  'නොදන්නා ද්‍රව්‍යය': 'Unknown material',
  'ඉතිරි: ': 'Remaining: ',
  'කැබලි නිදහස් කරන්න': 'Release piece',
  'ඉතිරි වෙන්කිරීම නිදහස් කරන්න': 'Release remaining reservation',
  'නිදහස් කරන්න': 'Release',
  'නිදහස් කිරීමේ සටහන': 'Release note',
  'තෝරාගත් ප්‍රමාණය නිදහස් කරන්න': 'Release selected quantity',
  'ගනුදෙනු සටහන් (': 'Transaction history (',
  'වෙන්කළා': 'Reserved',
  'නිදහස් කළා': 'Released',
  'නිකුත් කිරීමේදී භාවිතා කළා': 'Consumed on issue',
  'ප්‍රවේශය සීමා කර ඇත': 'Access restricted',
  'ද්‍රව්‍ය වෙන්කිරීම සාර්ථකව සුරැකිණි.': 'Reservation saved successfully.',
  'තෝරාගත් වෙන්කිරීම නිදහස් කෙරිණි.': 'Selected reservation released.',
  'විවෘත වැඩ ඇණවුමක් තෝරන්න.': 'Select an open job.',
  'වෙන් කිරීමට ද්‍රව්‍යයක් හෝ කැබලි තෝරන්න.':
    'Select materials or pieces to reserve.',
  'ද්‍රව්‍ය වෙන්කිරීම් කළමනාකරණයට පරිපාලක හෝ කළමනාකරු අවශ්‍යය.':
    'Only administrators and managers can manage reservations.',
  'ද්‍රව්‍ය වෙන් කිරීමේදී දෝෂයක් ඇති විය.':
    'An error occurred while reserving materials.',
  'වෙන්කිරීම නිදහස් කිරීමේදී දෝෂයක් ඇති විය.':
    'An error occurred while releasing the reservation.',
  'නිදහස් කිරීමට ද්‍රව්‍ය පේළි තෝරන්න.':
    'Select reservation lines to release.',
  'එක් වරකට පේළි 100ක් දක්වා පමණක් නිදහස් කළ හැක.':
    'You can release up to 100 lines at a time.',
  'ද්‍රව්‍ය වෙන් කළ නොහැක.': 'Unable to reserve materials.',
  'වෙන්කිරීම නිදහස් කළ නොහැක.': 'Unable to release reservation.',
  'දත්ත පූරණය කළ නොහැක.': 'Unable to load data.',
  'වෙන්කිරීම් දත්ත පූරණය කළ නොහැක.':
    'Unable to load reservation data.',
  'කැබලි තොරතුරු පූරණය කළ නොහැක.':
    'Unable to load piece details.',
  'වෙන්කිරීම සුරැකිණි. නමුත් නවතම ඉතිහාසය පූරණය කළ නොහැකි විය; පිටුව නැවත පූරණය කරන්න.':
    'Reservation saved, but the latest history could not be loaded. Refresh the page.',
  'වෙන්කිරීම නිදහස් කෙරිණි. නමුත් නවතම ඉතිහාසය පූරණය කළ නොහැකි විය; පිටුව නැවත පූරණය කරන්න.':
    'Reservation released, but the latest history could not be loaded. Refresh the page.',
  'වෙන්කිරීමේ ඉතිරි ප්‍රමාණයට වඩා වැඩි විය නොහැක.':
    'The release quantity cannot exceed the remaining reservation.',
}

const englishBySinhala = new Map(
  Object.entries(translations)
    .filter(([key]) => /[\u0D80-\u0DFF]/.test(key))
    .map(([sinhala, english]) => [sinhala, english])
)
for (const [english, sinhala] of Object.entries(translations)) {
  if (!/[\u0D80-\u0DFF]/.test(english)) {
    englishBySinhala.set(sinhala, english)
  }
}

const sinhalaByEnglish = new Map(
  Object.entries(translations).filter(
    ([english]) => !/[\u0D80-\u0DFF]/.test(english)
  )
)

export function translate(language: UiLanguage, text: string) {
  if (language === 'si') return sinhalaByEnglish.get(text) ?? text
  return englishBySinhala.get(text) ?? text
}

type LanguageContextValue = {
  language: UiLanguage
  setLanguage: (language: UiLanguage) => Promise<void>
  t: (text: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({
  language,
  onLanguageChange,
  children,
}: {
  language: UiLanguage
  onLanguageChange: (language: UiLanguage) => Promise<void>
  children: ReactNode
}) {
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage: onLanguageChange,
      t: (text) => translate(language, text),
    }),
    [language, onLanguageChange]
  )

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used inside LanguageProvider.')
  }
  return context
}
