/* Max DG Power — DG Set ERP (browser prototype; data is saved in this browser's localStorage) */
(function () {
  'use strict';

  // ---------- helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toISOString().slice(0, 10);
  const inr = (n) => (n === '' || n == null || isNaN(n)) ? '' : '₹ ' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const invoiceNumber = (n) => inr(n).replace(/^₹\s*/, '');
  const fmtDate = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd}-${m}-${y}`; };
  const fy = (d) => { const dt = d ? new Date(d) : new Date(); let y = dt.getFullYear(); if (dt.getMonth() < 3) y -= 1; return `${String(y).slice(2)}-${String(y + 1).slice(2)}`; };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  const ICON = {
    leads: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6m-3-3h6"/>',
    jobs: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4V2h6v2m-6 6h6m-6 5h6"/>',
    service: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    trading: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    rental: '<rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    amc: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><polyline points="9 16 11 18 15 14"/>',
    quotations: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    masters: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  };
  const svg = (k, size = 24, stroke = '#fff') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

  // ---------- option lists ----------
  const O = {
    leadType: ['Service', 'Trading', 'Rental', 'AMC'],
    source: ['Call', 'Walk-in', 'WhatsApp', 'Website', 'Reference', 'Existing Customer'],
    jobType: ['Breakdown', 'Preventive Maintenance', 'AMC Visit', 'Warranty', 'Installation & Commissioning', 'Overhauling', 'Inspection'],
    make: ['Cummins', 'Kirloskar', 'Mahindra', 'Escorts', 'Ashok Leyland', 'Perkins', 'Other'],
    gst: ['18', '28', '12', '5', '0'],
    uom: ['Nos', 'Ltr', 'Set', 'Kg', 'Mtr'],
    category: ['Filters', 'Oil & Lubricants', 'Spares', 'Batteries', 'AVR & Controllers', 'Others'],
    kva: ['5', '7.5', '10', '15', '20', '25', '30', '40', '45', '50', '62.5', '75', '82.5', '100', '125', '140', '160', '180', '200', '250', '320', '380', '400', '500', '600', '625', '750', '1010', '1250', '1500', '2000', '2250'],
    roles: ['Super Admin', 'Branch Manager', 'Sales / CRM', 'Service Coordinator', 'Engineer', 'Store Keeper', 'Rental Coordinator', 'Accounts'],
    state: ['Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Other'],
  };

  // ---------- entities ----------
  // field: k key, l label, t type (text|number|money|date|select|ref|textarea), o options, ref entity, req, def, wide, hint
  const F = {
    date: { k: 'date', l: 'Date', t: 'date', def: today },
    branch: { k: 'branch', l: 'Branch', t: 'ref', ref: 'branches' },
    customer: { k: 'customer', l: 'Customer', t: 'ref', ref: 'customers', req: true },
    leadNo: { k: 'leadNo', l: 'Lead No', t: 'ref', ref: 'leads' },
    engineer: { k: 'engineer', l: 'Engineer', t: 'ref', ref: 'users' },
    remarks: { k: 'remarks', l: 'Remarks', t: 'textarea', wide: true },
  };
  const st = (o, def) => ({ k: 'status', l: 'Status', t: 'select', o, req: true, def: def || o[0] });

  const jobLeadField = { ...F.leadNo, req: true, filterRef: (lead) => canCancelLead(lead) };
  const optionalOrderLeadField = { ...jobLeadField, req: false, placeholder: 'Select lead (optional)' };

  const quoteFields = [
    { k: 'quoteNo', l: 'Quotation No', t: 'text', req: true },
    { k: 'quoteDate', l: 'Quotation Date', t: 'date', req: true },
    { k: 'quoteAmount', l: 'Quotation Amount', t: 'money', req: true },
    { k: 'quotePdf', l: 'Quotation PDF', t: 'file', accept: '.pdf,application/pdf', req: true },
  ];
  const quoteStages = ['Quotation Required', 'Check Quotation', 'Send Quotation', 'Pending Approval'];
  const isUnstartedServiceQuote = (lead) => lead?.type === 'Service' && lead.quoteRequired === 'Yes' && lead.status === 'Won' && !!lead.jobNo && !lead.quoteNo && !lead.quoteDate && !lead.quotePdf;
  const isCancelledLead = (lead) => ['Cancelled', 'Canceled', 'Cancel'].includes(String(lead?.status || '').trim()) || !!lead?.cancelDate;
  const isRejectedLead = (lead) => ['Rejected', 'Qtn Rejected', 'Quotation Rejected'].includes(String(lead?.status || '').trim());
  const isUnstartedRentalQuote = (lead) => lead?.type === 'Rental' && lead.quoteRequired === 'Yes' && !isCancelledLead(lead) && !isRejectedLead(lead) && lead.status !== 'Quotation Approved' && !quoteStages.includes(lead.status) && !lead.quoteNo && !lead.quoteDate && !lead.quotePdf;
  const E = {
    leads: { one: 'Lead', prefix: 'LN', fmt: (f) => `${f}/LN`, label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [F.date, F.customer, { k: 'address', l: 'Address', t: 'textarea' }, { k: 'contact', l: 'Contact Person', t: 'text' }, { k: 'phone', l: 'Mobile', t: 'tel' }, { ...F.branch, req: true, customerBranch: true }, { k: 'requirement', l: 'Lead Description', t: 'textarea', req: true, wide: true }, { k: 'type', l: 'Lead Type', t: 'select', o: O.leadType, req: true }, { k: 'source', l: 'Source', t: 'select', o: O.source, req: true, placeholder: 'Select source' }, { k: 'owner', l: 'Lead Owner', t: 'ref', ref: 'users', req: true }, { k: 'quoteRequired', l: 'Quotation Required', t: 'yesno', def: 'No', showIf: { k: 'type', v: 'Trading' } }, ...quoteFields.map(f => ({ ...f, hidden: true })), { k: 'followUpDate', l: 'Next Follow Up Date', t: 'date', showIf: { k: 'type', v: 'Trading' } }, { k: 'followUpActionDate', l: 'Follow Up Date', t: 'date', hidden: true }, { k: 'followUpRemarks', l: 'Follow Up Remarks', t: 'textarea', showIf: { k: 'type', v: 'Trading' } }, { k: 'engineSerial', l: 'Engine Serial Number', t: 'text' }, { k: 'kva', l: 'Rating/KVA', t: 'text' }, { k: 'make', l: 'Engine Make', t: 'text' }, { k: 'visitTo', l: 'Visit Assigned To', t: 'ref', ref: 'users' }, { k: 'assignDate', l: 'Assign Date', t: 'date', hidden: true }, { k: 'assignBy', l: 'Assign By', t: 'text', hidden: true }, { k: 'chargeable', l: 'Service Charges Applicable', t: 'yesno', req: true, def: 'Yes' }, { k: 'cancelDate', l: 'Cancel Date', t: 'date', hidden: true }, { k: 'cancelBy', l: 'Cancel By', t: 'text', hidden: true }, { k: 'cancelRemarks', l: 'Cancel Remarks', t: 'textarea', hidden: true }, { ...st(['New', 'Contacted', 'Quotation Sent', 'Won', 'Lost', 'Cancelled']), hidden: true }],
      cols: ['no', 'date', 'customer', 'branch', 'phone', 'type', 'owner', 'jobNo', 'status'], noChips: true, noDelete: true },

    serviceJobs: { one: 'Job', prefix: 'JN', fmt: (f) => `${f}/JN`, label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [F.date, jobLeadField, F.branch, { ...F.customer, lockBy: 'leadNo' }, { k: 'site', l: 'Location', t: 'textarea' }, { k: 'dgSet', l: 'DG set', t: 'ref', ref: 'customerDG', hidden: true }, { k: 'jobType', l: 'Job type', t: 'select', o: O.jobType, def: 'Breakdown', hidden: true }, { ...F.engineer, hidden: true }, { k: 'visitDate', l: 'Visit date', t: 'date', hidden: true }, { k: 'serviceCharge', l: 'Service charge line (₹)', t: 'money', hidden: true }, { k: 'partsAmount', l: 'Parts line (₹)', t: 'money', hidden: true }, { k: 'complaint', l: 'Complaint / task', t: 'textarea', wide: true, hidden: true }, { k: 'subtasks', l: 'Tasks', t: 'subtasks', wide: true, materialIssueAction: true }, st(['Open', 'Complete']), { k: 'dcInfo', l: '', t: 'jobdc', wide: true, virtual: true, viewOnly: true }],
      cols: ['no', 'date', 'leadNo', 'customer', 'site', 'subtasks', 'status', 'cancelRemarks', 'cancelBy'], noDelete: true,
      invoiceOn: null },

    challans: { one: 'Delivery Challan', prefix: 'DC', label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [F.date, { k: 'jobNo', l: 'Job No.', t: 'ref', ref: 'serviceJobs', req: true }, { ...F.customer, l: 'Client Name', lockBy: 'jobNo', lockAlways: true }, { k: 'dispatch', l: 'Dispatch Through', t: 'text', hidden: true }, { k: 'cnNo', l: 'CN No.', t: 'text', hidden: true }, { k: 'issueBy', l: 'Issue By', t: 'ref', ref: 'users', req: true, hidden: true }, { k: 'rentalReturnInfo', l: '', t: 'rentalreturninfo', wide: true, virtual: true, hidden: true },
        { k: 'lines', l: 'Items', t: 'lines', wide: true, cols: [{ k: 'item', l: 'Item', t: 'itemref', w: 3 }, { k: 'qty', l: 'Qty', t: 'number', w: 1 }, { k: 'unit', l: 'Unit', t: 'select', o: O.uom, w: 1 }, { k: 'remarks', l: 'Remarks', t: 'text', w: 2.5 }] },
        { k: 'type', l: 'Challan type', t: 'select', o: ['Service', 'Parts', 'Trading', 'Rental'], def: 'Service', hidden: true }, { k: 'items', l: 'Items / DG set', t: 'textarea', hidden: true }, { k: 'returnable', l: 'Returnable', t: 'select', o: ['No', 'Yes'], hidden: true }, { k: 'materialType', l: 'Material Type', t: 'select', o: ['Issue', 'Return'], def: 'Issue', hidden: true }, { ...st(['Draft', 'Dispatched', 'Delivered', 'Returned', 'Cancelled']), hidden: true }],
      cols: ['no', 'date', 'jobNo', 'customer', 'dispatch', 'cnNo', 'lines'], noChips: true },

    fsr: { one: 'Field Service Report', prefix: 'FSR', label: (r) => `${r.no} — ${r.jobNo || ''}`,
      fields: [F.date, { k: 'jobNo', l: 'Job', t: 'ref', ref: 'serviceJobs', req: true }, F.engineer, { k: 'checkIn', l: 'Check-in time', t: 'text', hint: 'e.g. 10:30' }, { k: 'runningHours', l: 'Running hours', t: 'number' }, { k: 'voltage', l: 'Voltage (V)', t: 'text' }, { k: 'frequency', l: 'Frequency (Hz)', t: 'text' }, { k: 'load', l: 'Load / current (A)', t: 'text' }, { k: 'battery', l: 'Battery voltage', t: 'text' }, { k: 'oilPressure', l: 'Oil pressure', t: 'text' }, { k: 'coolant', l: 'Coolant temp (°C)', t: 'text' }, { k: 'partsUsed', l: 'Parts consumed', t: 'textarea', wide: true }, { k: 'workDone', l: 'Work done', t: 'textarea', wide: true, req: true }, { k: 'recommendation', l: 'Recommendations', t: 'textarea', wide: true }, { k: 'nextService', l: 'Next service due', t: 'date' }, { k: 'customerName', l: 'Customer sign-off name', t: 'text', req: true }, st(['Submitted', 'Approved'])],
      cols: ['no', 'date', 'jobNo', 'engineer', 'customerName', 'status'] },

    invoices: { one: 'Invoice', prefix: 'INV', label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [F.date, { k: 'jobNo', l: 'Job No.', t: 'ref', ref: 'serviceJobs', req: true }, { ...F.customer, lockBy: 'jobNo', lockAlways: true }, { ...F.branch, lockBy: 'jobNo', lockAlways: true },
        { k: 'remarks', l: 'Remarks', t: 'textarea', wide: true },
        { k: 'jobInfo', l: '', t: 'jobinfo', wide: true, virtual: true },
        { k: 'rentalMaterialSummary', l: 'Rental Materials', t: 'rentalmaterialsummary', wide: true, virtual: true, hidden: true },
        { k: 'otherCharge', l: 'Other Charge (₹)', t: 'money', def: 0, hidden: true },
        { k: 'billAmount', l: 'Amount (₹)', t: 'money', req: true }, { k: 'gstRate', l: 'GST %', t: 'select', o: O.gst, placeholder: 'Select GST %', req: true },
        { k: 'gstAmount', l: 'GST (₹)', t: 'money', readOnly: true }, { k: 'roundOff', l: 'Round Off', t: 'money' }, { k: 'totalAmount', l: 'Total Amount (₹)', t: 'money', readOnly: true }, { k: 'materialQtyInvoice', l: 'Material - Qty Invoice', t: 'number', req: true, showIf: { k: 'source', v: 'Material' } }, { k: 'materialInvoiceLines', l: '', t: 'textarea', hidden: true }, { k: 'selectedItems', l: '', t: 'textarea', hidden: true },
        { k: 'cancelDate', l: 'Cancel Date', t: 'date', hidden: true }, { k: 'cancelBy', l: 'Cancel By', t: 'text', hidden: true }, { k: 'cancelReason', l: 'Cancel Reason', t: 'textarea', hidden: true }, { k: 'source', l: 'Business line', t: 'select', o: ['Service', 'Material', 'Trading', 'Rental', 'AMC'], def: 'Service', hidden: true }, { k: 'taxable', l: 'Taxable value (₹)', t: 'money', hidden: true }, { k: 'placeOfSupply', l: 'Place of supply', t: 'select', o: O.state, hidden: true }, { ...st(['Draft', 'Final', 'Paid', 'Cancelled']), hidden: true }],
      cols: ['no', 'date', 'jobNo', 'customer', 'branch', 'billAmount', 'gstRate', 'gstAmount', 'roundOff', 'totalAmount'], noChips: true },

    customerDG: { one: 'Customer DG Set', prefix: 'EQ', label: (r) => `${r.customer || ''} · ${r.kva || ''} kVA · ${r.engineSerial || ''}`, statusKey: 'warranty',
      fields: [F.customer, { k: 'site', l: 'Site', t: 'text' }, { k: 'make', l: 'Make', t: 'select', o: O.make, req: true }, { k: 'model', l: 'Model', t: 'text' }, { k: 'kva', l: 'Rating (kVA)', t: 'number', req: true }, { k: 'engineSerial', l: 'Engine serial no', t: 'text', req: true }, { k: 'altSerial', l: 'Alternator serial no', t: 'text' }, { k: 'installDate', l: 'Installation date', t: 'date' }, { k: 'runningHours', l: 'Running hours', t: 'number' }, { k: 'warranty', l: 'Coverage', t: 'select', o: ['In Warranty', 'Under AMC', 'Out of Warranty'], def: 'Out of Warranty' }],
      cols: ['no', 'customer', 'make', 'kva', 'engineSerial', 'warranty'] },

    counterSales: { one: 'Order', prefix: 'ORD', label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [{ ...F.date, req: true }, optionalOrderLeadField, { ...F.customer, lockBy: 'leadNo' }, { ...F.branch, t: 'text', lockBy: 'customer', lockAlways: true }, { k: 'items', l: 'Order Items', t: 'lines', orderItems: true, autoUnit: true, wide: true, cols: [{ k: 'item', l: 'Item', t: 'itemref', w: 4 }, { k: 'qty', l: 'Qty', t: 'number', w: 1 }, { k: 'unit', l: 'Unit', t: 'select', o: O.uom, w: 1.2 }, { k: 'rate', l: 'Rate (₹)', t: 'number', w: 1.5 }, { k: 'amount', l: 'Amount (₹)', t: 'computed', w: 1.7 }] }, { k: 'amount', l: 'Taxable amount (₹)', t: 'money', hidden: true }, { k: 'gstRate', l: 'GST %', t: 'select', o: O.gst, hidden: true }, { k: 'dispatchItems', l: 'Dispatch items', t: 'textarea', hidden: true }, { k: 'dispatchHistory', l: 'Dispatch history', t: 'textarea', hidden: true }, { k: 'dispatchQty', l: 'Dispatched quantity', t: 'number', hidden: true }, { k: 'dispatchBy', l: 'Dispatch by', t: 'text', hidden: true }, { k: 'dispatchDate', l: 'Dispatch date', t: 'date', hidden: true }, { k: 'dispatchProof', l: 'Dispatch proof', t: 'text', hidden: true }, { ...st(['Open', 'Dispatched', 'Closed']), hidden: true }],
      cols: ['no', 'date', 'customer', 'amount', 'status'],
      invoiceOn: null,
      challanOn: { status: 'Dispatched', type: 'Trading' } },

    items: { one: 'Item', prefix: null, label: (r) => (r.code ? `${r.code} — ${r.name || ''}` : (r.name || '')),
      fields: [{ k: 'name', l: 'Item name', t: 'text', req: true, wide: true }, { k: 'hsn', l: 'HSN', t: 'text' }, { k: 'uom', l: 'Unit', t: 'select', o: O.uom }, { k: 'reorder', l: 'Reorder level', t: 'number' },
        { k: 'code', l: 'Item code', t: 'text', hidden: true }, { k: 'category', l: 'Category', t: 'select', o: O.category, hidden: true }, { k: 'gstRate', l: 'GST %', t: 'select', o: O.gst, hidden: true }, { k: 'price', l: 'Sale price (₹)', t: 'money', hidden: true }, { ...F.branch, hidden: true }, { k: 'stock', l: 'Stock on hand', t: 'number', hidden: true }],
      cols: ['name', 'hsn', 'uom', 'reorder'] },

    rentalItems: { one: 'Rental Item', prefix: null, label: (r) => r.name || '',
      fields: [{ k: 'name', l: 'Rental Item', t: 'text', req: true, wide: true }, { k: 'uom', l: 'Unit', t: 'select', o: O.uom, req: true }],
      cols: ['name', 'uom'] },

    purchaseOrders: { one: 'Purchase Order', prefix: 'PO', label: (r) => `${r.no} — ${r.vendor || ''}`,
      fields: [F.date, { k: 'vendor', l: 'Vendor', t: 'ref', ref: 'vendors', req: true }, F.branch, { k: 'items', l: 'Items', t: 'textarea', wide: true }, { k: 'amount', l: 'Amount (₹)', t: 'money' }, { k: 'grnNo', l: 'GRN / bill no', t: 'text', hint: 'Fill when material is received' }, st(['Draft', 'Ordered', 'Received (GRN)'])],
      cols: ['no', 'date', 'vendor', 'branch', 'amount', 'status'] },

    stockTransfers: { one: 'Stock Transfer', prefix: 'ST', label: (r) => r.no,
      fields: [F.date, { k: 'fromBranch', l: 'From branch', t: 'ref', ref: 'branches', req: true }, { k: 'toBranch', l: 'To branch', t: 'ref', ref: 'branches', req: true }, { k: 'item', l: 'Item', t: 'ref', ref: 'items', req: true }, { k: 'qty', l: 'Quantity', t: 'number', req: true }, st(['In Transit', 'Received'])],
      cols: ['no', 'date', 'fromBranch', 'toBranch', 'item', 'qty', 'status'] },

    stockAdjust: { one: 'Stock Adjustment', prefix: 'SA', label: (r) => r.no,
      fields: [F.date, { k: 'item', l: 'Item', t: 'ref', ref: 'items', req: true }, { k: 'qty', l: 'Quantity (+ / −)', t: 'number', req: true, hint: 'Use a minus sign to reduce stock' }, { k: 'reason', l: 'Reason', t: 'select', o: ['Count correction', 'Damage', 'Expired', 'Other'] }, F.remarks, st(['Pending Approval', 'Approved', 'Rejected'])],
      cols: ['no', 'date', 'item', 'qty', 'reason', 'status'] },

    rentalJobs: { one: 'Rental Job Card', prefix: 'RJC', label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [F.date, jobLeadField, F.branch, F.customer, { k: 'site', l: 'Site address', t: 'textarea', req: true }, { k: 'dgUnit', l: 'Rental DG set', t: 'ref', ref: 'fleet', req: true, filterRef: (r) => r.status === 'Available' }, { k: 'rent', l: 'Rent amount (₹)', t: 'money', req: true }, { k: 'cycle', l: 'Billing cycle', t: 'select', o: ['Monthly', 'Daily', 'Hourly'] }, { k: 'startDate', l: 'Start date', t: 'date', def: today }, { k: 'expectedReturn', l: 'Expected return', t: 'date' }, { k: 'deposit', l: 'Security deposit (₹)', t: 'money' }, { k: 'transport', l: 'Transport charges (₹)', t: 'money' }, { k: 'openingHours', l: 'Opening hour meter', t: 'number' }, { k: 'fuel', l: 'Fuel by', t: 'select', o: ['Customer', 'Company'] }, F.remarks, st(['On Rent', 'Return Due', 'Returned', 'Closed'])],
      cols: ['no', 'date', 'customer', 'dgUnit', 'rent', 'cycle', 'status'] },

    fleet: { one: 'Rental DG Unit', prefix: null, label: (r) => `${r.assetCode || ''} · ${r.kva || ''} kVA`,
      fields: [{ k: 'assetCode', l: 'Asset code', t: 'text', req: true }, { k: 'make', l: 'Make', t: 'select', o: O.make }, { k: 'model', l: 'Model', t: 'text' }, { k: 'kva', l: 'Rating (kVA)', t: 'number', req: true }, { k: 'engineSerial', l: 'Engine serial no', t: 'text' }, F.branch, { k: 'hourMeter', l: 'Hour meter', t: 'number' }, { k: 'location', l: 'Current location', t: 'text' }, st(['Available', 'On Rent', 'Under Maintenance'])],
      cols: ['assetCode', 'make', 'kva', 'branch', 'location', 'hourMeter', 'status'] },

    returns: { one: 'DG Return', prefix: 'RET', label: (r) => r.no,
      fields: [F.date, { k: 'rentalJob', l: 'Rental job card', t: 'ref', ref: 'rentalJobs', req: true, filterRef: (r) => r.status === 'On Rent' || r.status === 'Return Due' }, { k: 'closingHours', l: 'Closing hour meter', t: 'number' }, { k: 'condition', l: 'Condition', t: 'select', o: ['Good', 'Minor Damage', 'Major Damage'] }, { k: 'fuelLevel', l: 'Fuel level', t: 'text' }, { k: 'damage', l: 'Damage / shortage charges (₹)', t: 'money' }, F.remarks, st(['Inspected', 'Settled'])],
      cols: ['no', 'date', 'rentalJob', 'condition', 'damage', 'status'] },

    rentalBilling: { one: 'Rental Bill', prefix: 'RB', label: (r) => r.no,
      fields: [{ k: 'rentalJob', l: 'Rental job card', t: 'ref', ref: 'rentalJobs', req: true }, { k: 'from', l: 'Period from', t: 'date', req: true }, { k: 'to', l: 'Period to', t: 'date', req: true }, { k: 'amount', l: 'Amount (₹)', t: 'money', req: true }, st(['Due', 'Invoiced'])],
      cols: ['no', 'rentalJob', 'from', 'to', 'amount', 'status'],
      invoiceOn: { status: 'Invoiced', source: 'Rental', amount: (r) => +r.amount || 0, job: (r) => r.rentalJob } },

    fleetMaint: { one: 'Fleet Maintenance', prefix: 'FM', label: (r) => r.no,
      fields: [F.date, { k: 'dgUnit', l: 'Rental DG set', t: 'ref', ref: 'fleet', req: true }, { k: 'work', l: 'Work', t: 'textarea', wide: true, req: true }, F.engineer, { k: 'cost', l: 'Cost (₹)', t: 'money' }, st(['Scheduled', 'In Progress', 'Done'])],
      cols: ['no', 'date', 'dgUnit', 'engineer', 'cost', 'status'] },

    amcContracts: { one: 'AMC Contract', prefix: 'AMC', label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [
        F.customer,
        { ...F.branch, req: true },
        { k: 'phone', l: 'Mobile', t: 'tel' },
        { k: 'address', l: 'Address', t: 'textarea', wide: true },
        { k: 'startDate', l: 'AMC Start Date', t: 'date', req: true, def: () => amcToday() },
        { k: 'nextDate', l: 'Next AMC Date', t: 'date' },
        { k: 'periodDays', l: 'Period Days', t: 'number' },
        { k: 'engineSerial', l: 'Engine SL No.', t: 'text' },
        { k: 'modelNo', l: 'Model No.', t: 'text' },
        { k: 'kva', l: 'Rating/KVA', t: 'text' },
        { k: 'make', l: 'Make', t: 'text' },
        { ...F.leadNo, hidden: true }, { k: 'dgSet', l: 'DG set', t: 'ref', ref: 'customerDG', hidden: true },
        { k: 'completedVisits', l: 'Completed AMC Visits', t: 'textarea', hidden: true },
        { k: 'endDate', l: 'End date', t: 'date', hidden: true }, { k: 'visits', l: 'PM visits in period', t: 'number', hidden: true },
        { k: 'value', l: 'Contract value (₹)', t: 'money', hidden: true }, { k: 'type', l: 'AMC type', t: 'select', o: ['Comprehensive', 'Non-comprehensive (labour only)'], hidden: true },
        { ...st(['Active', 'Expiring', 'Expired', 'Inactive']), hidden: true },
      ],
      cols: ['no', 'customer', 'branch', 'phone', 'startDate', 'nextDate', 'periodDays', 'kva', 'status'],
      guard: (r) => r.periodDays && (!Number.isSafeInteger(Number(r.periodDays)) || Number(r.periodDays) < 1)
        ? 'Enter Period Days as a positive whole number'
        : r.nextDate && r.nextDate < r.startDate ? 'Next AMC Date must be on or after the AMC Start Date' : '',
    },

    pmVisits: { one: 'PM Visit', prefix: 'PM', label: (r) => r.no,
      fields: [{ k: 'contract', l: 'AMC contract', t: 'ref', ref: 'amcContracts', req: true }, F.customer, { k: 'dueDate', l: 'Due date', t: 'date', req: true }, F.engineer, { k: 'jobNo', l: 'Service job card', t: 'text' }, st(['Scheduled', 'Due', 'Overdue', 'Done'])],
      cols: ['no', 'contract', 'customer', 'dueDate', 'engineer', 'status'] },

    quotations: { one: 'Quotation', prefix: 'QT', label: (r) => `${r.no} — ${r.customer || ''}`,
      fields: [F.date, { k: 'type', l: 'Quotation for', t: 'select', o: O.leadType, req: true }, F.leadNo, F.customer, F.branch, { k: 'items', l: 'Items / scope', t: 'textarea', wide: true }, { k: 'amount', l: 'Amount (₹)', t: 'money' }, { k: 'validTill', l: 'Valid till', t: 'date' }, { k: 'followUp', l: 'Next follow-up', t: 'date' }, st(['Draft', 'Sent', 'Follow-up', 'Won', 'Lost'])],
      cols: ['no', 'date', 'type', 'customer', 'amount', 'validTill', 'status'] },

    templates: { one: 'Template', prefix: null, label: (r) => r.name, statusKey: 'type',
      fields: [{ k: 'name', l: 'Template name', t: 'text', req: true }, { k: 'type', l: 'Used for', t: 'select', o: ['Quotation', 'Invoice', 'Delivery Challan', 'FSR', 'WhatsApp message'] }, { k: 'body', l: 'Text / terms', t: 'textarea', wide: true }],
      cols: ['name', 'type'] },

    // masters
    branches: { one: 'Branch', prefix: null, label: (r) => r.name, fields: [{ k: 'name', l: 'Branch name', t: 'text', req: true, wide: true }], cols: ['name'] },
    warehouses: { one: 'Warehouse', prefix: null, label: (r) => r.name, statusKey: 'type', fields: [{ k: 'name', l: 'Warehouse name', t: 'text', req: true }, F.branch, { k: 'type', l: 'Type', t: 'select', o: ['Main Store', 'Service Van', 'Site Store'] }], cols: ['name', 'branch', 'type'] },
    users: { one: 'User', prefix: null, label: (r) => r.name, fields: [{ k: 'name', l: 'Employee Name', t: 'text', req: true }, { k: 'address', l: 'Employee Address', t: 'textarea', wide: true }, { k: 'mobile', l: 'Mobile No.', t: 'tel', req: true }, { k: 'email', l: 'Email Id', t: 'email' }, { k: 'branch', l: 'Branch', t: 'multiref', ref: 'branches', wide: true, hint: 'Tick every branch this employee works in' }], cols: ['name', 'mobile', 'email', 'branch'] },
    customers: { one: 'Customer', prefix: null, label: (r) => r.name, fields: [{ k: 'name', l: 'Client Name', t: 'text', req: true }, { k: 'address', l: 'Client Address', t: 'textarea', req: true, wide: true }, { k: 'contact', l: 'Contact Person', t: 'text', req: true }, { k: 'phone', l: 'Mobile No.', t: 'tel', req: true }, { k: 'email', l: 'Email Id', t: 'email' }, { k: 'gstin', l: 'Client GST', t: 'text' }, { k: 'billingName', l: 'Billing Name', t: 'text' }, { k: 'billingAddress', l: 'Billing Address', t: 'textarea', wide: true }, { k: 'gstCert', l: 'GST Certificate', t: 'file', wide: true, hint: 'PDF or image, up to 1.5 MB' }, { k: 'branch', l: 'Branch', t: 'ref', ref: 'branches', req: true }], cols: ['name', 'contact', 'phone', 'branch', 'gstin', 'gstCert'] },
    engineers: { one: 'Engineer', prefix: null, label: (r) => r.name, fields: [{ k: 'name', l: 'Name', t: 'text', req: true }, { k: 'mobile', l: 'Mobile', t: 'text' }, F.branch, { k: 'skills', l: 'Skills', t: 'text', hint: 'e.g. Cummins, electrical' }, { k: 'active', l: 'Active', t: 'select', o: ['Yes', 'No'] }], cols: ['name', 'mobile', 'branch', 'skills'] },
    serviceCharges: { one: 'Service Charge', prefix: null, label: (r) => r.name, fields: [{ k: 'name', l: 'Charge name', t: 'text', req: true, hint: 'e.g. Visit charge' }, { k: 'sac', l: 'SAC', t: 'text' }, { k: 'rate', l: 'Rate (₹)', t: 'money' }, { k: 'gstRate', l: 'GST %', t: 'select', o: O.gst }], cols: ['name', 'sac', 'rate', 'gstRate'] },
    dgModels: { one: 'DG Model', prefix: null, label: (r) => `${r.make} ${r.model}`, statusKey: 'make', fields: [{ k: 'make', l: 'Make', t: 'select', o: O.make, req: true }, { k: 'model', l: 'Model', t: 'text', req: true }, { k: 'kva', l: 'Rating (kVA)', t: 'number' }, { k: 'engine', l: 'Engine model', t: 'text' }], cols: ['make', 'model', 'kva', 'engine'] },
    vendors: { one: 'Vendor', prefix: null, label: (r) => r.name, fields: [{ k: 'name', l: 'Vendor name', t: 'text', req: true }, { k: 'gstin', l: 'GSTIN', t: 'text' }, { k: 'phone', l: 'Phone', t: 'text' }, { k: 'city', l: 'City', t: 'text' }], cols: ['name', 'phone', 'city', 'gstin'] },
    gst: { one: 'HSN / SAC Code', prefix: null, label: (r) => r.code, statusKey: 'kind', fields: [{ k: 'code', l: 'Code', t: 'text', req: true }, { k: 'kind', l: 'Type', t: 'select', o: ['HSN', 'SAC'] }, { k: 'rate', l: 'GST %', t: 'select', o: O.gst }, { k: 'description', l: 'Description', t: 'text', wide: true }], cols: ['code', 'kind', 'rate', 'description'] },
    numberSeries: { one: 'Number Series', prefix: null, label: (r) => r.docType, fields: [{ k: 'docType', l: 'Document', t: 'text', req: true }, { k: 'format', l: 'Format', t: 'text', hint: 'e.g. {BRANCH}/SJC/{FY}/{SEQ}' }, { k: 'note', l: 'Note', t: 'text', wide: true }], cols: ['docType', 'format', 'note'] },
    lists: { one: 'List Value', prefix: null, label: (r) => r.value, statusKey: 'listType', fields: [{ k: 'listType', l: 'List', t: 'select', o: ['Price List', 'Payment Term', 'Lead Source'], req: true }, { k: 'value', l: 'Value', t: 'text', req: true }], cols: ['listType', 'value'] },
  };

  const COL_LABEL = { loginId: 'Login ID', passwordStatus: 'Password', jobNo: 'Job No', no: 'No', date: 'Date', total: 'Total (incl. GST)', stockFlag: 'Stock status', dispatchSummary: 'Dispatched Items / Remarks', leadRemarks: 'Remarks', dispatchItem: 'Item', orderedQty: 'Order Qty', dispatchedQty: 'Dispatched Qty', remainingQty: 'Pending Qty', pendingDispatchItems: 'Pending Items', pendingDispatchQty: 'Pending Qty', dispatchRemarks: 'Remarks' };
  const plural = (w) => /(ch|sh|s|x)$/i.test(w) ? w + 'es' : w + 's';
  const fieldOf = (ent, k) => E[ent].fields.find((f) => f.k === k);
  const colLabel = (ent, k, leadType = '') => (ent === 'leads' && ['Service', 'Rental'].includes(leadType) && ({ quoteNo: 'Qtn No.', quoteDate: 'Qtn Dt.', quoteAmount: 'Qtn Amount', quotePdf: 'Qtn Document' })[k]) || (ent === 'leads' && k === 'quotePdf' ? 'Quotation Document' : null) || COL_LABEL[k] || (fieldOf(ent, k) || {}).l || k;

  // ---------- modules & menus ----------
  const M = {
    leads: { name: 'Leads', color: '#2563EB', ink: '#1D4ED8', tint: '#DBEAFE', main: 'leads',
      menu: [
        { id: 'service', label: 'Service', title: 'Service Leads', entity: 'leads', filter: { type: 'Service' } },
        { id: 'trading', label: 'Trading', title: 'Trading Leads', entity: 'leads', filter: { type: 'Trading' } },
        { id: 'rental', label: 'Rental', title: 'Rental Leads', entity: 'leads', filter: { type: 'Rental' } },
        { id: 'master', label: 'Leads Master', entity: 'leads' },
      ] },
    jobs: { name: 'Jobs', color: '#EA580C', ink: '#C2410C', tint: '#FFEDD5',
      menu: [
        { id: 'dashboard', label: 'Dashboard', view: 'commonJobs' },
        { id: 'jobs', label: 'Jobs', view: 'commonJobs' },
        { id: 'subtasks', label: 'Job Items', view: 'commonJobs' },
        { id: 'challans', label: 'Material', view: 'commonJobs' },
        { id: 'invoices', label: 'Invoices', view: 'commonJobs' },
      ] },
    service: { name: 'Service', color: '#2563EB', ink: '#1D4ED8', tint: '#DBEAFE', main: 'serviceJobs', flow: ['Lead', 'Job (auto no.)', 'Assign Engineer', 'Tasks', 'Material Issue', 'Complete Job', 'Invoice to Accounts'],
      menu: [
        { id: 'leads', label: 'Leads', entity: 'leads', filter: { type: 'Service' }, cols: ['no', 'date', 'customer', 'branch', 'phone', 'type', 'owner', 'jobNo', 'quoteNo', 'quoteDate', 'quoteAmount', 'quotePdf', 'status'] },
        { id: 'lead-in-progress', label: 'Lead in Progress', entity: 'leads', filter: { type: 'Service' }, include: (lead) => !isCancelledLead(lead) && !['Rejected', 'Qtn Rejected', 'Quotation Rejected'].includes(lead.status) && (() => { const jobs = all('serviceJobs').filter((job) => matchesNo(job.leadNo, lead.no) || matchesNo(lead.jobNo, job.no)); return !jobs.length || jobs.some((job) => job.status !== 'Complete'); })(), noAdd: true, empty: 'No leads in progress', cols: ['no', 'date', 'customer', 'branch', 'phone', 'type', 'owner', 'jobNo', 'quoteNo', 'quoteDate', 'quoteAmount', 'quotePdf', 'status'] },
        ...quoteStages.map(stage => ({ id: stage.toLowerCase().replaceAll(' ', '-'), label: stage, entity: 'leads', filter: { type: 'Service' }, include: (lead) => !isCancelledLead(lead) && (lead.status === stage || (stage === 'Quotation Required' && isUnstartedServiceQuote(lead))), tradeAction: stage, noAdd: true, empty: 'No quotations at this stage', cols: ['no', 'date', 'customer', 'requirement', 'branch', 'quoteNo', 'quoteDate', 'quoteAmount', 'quotePdf'] })),
        { id: 'pending-visit', label: 'Pending Assign Visit', entity: 'leads', filter: { type: 'Service' }, include: (lead) => !String(lead.visitTo || '').trim() && lead.status !== 'Cancelled', noAdd: true, empty: 'No visits pending assignment' },
        { id: 'jobs', label: 'Jobs', entity: 'serviceJobs' },
        { id: 'subtasks', label: 'Tasks', view: 'subtasks' },
        { id: 'pending-tasks', label: 'Pending Tasks', view: 'subtasks', taskStatus: 'Pending' },
        { id: 'completed-tasks', label: 'Completed Tasks', view: 'subtasks', taskStatus: 'Completed' },
        { id: 'material-return', label: 'Material Return', newLabel: 'Material Return', entity: 'challans', filter: { type: ['Service', 'Parts'] }, filterDefaults: { type: 'Service', materialType: 'Return' }, include: (challan) => (challan.materialType === 'Return' || challan.returnable === 'Yes') && challan.status !== 'Returned', empty: 'No material pending return', itemLevel: true },
        { id: 'challans', label: 'Material Issue', newLabel: 'Material Issue', entity: 'challans', filter: { type: ['Service', 'Parts'] }, itemLevel: true },
        { id: 'pending-invoice', label: 'Pending Invoice', view: 'subtasks', taskStatus: 'Completed', empty: 'No completed tasks pending invoice' },
        { id: 'invoices', label: 'Invoices', entity: 'invoices', filter: { source: ['Service', 'Material'] }, cols: ['no', 'date', 'jobNo', 'customer', 'branch', 'billAmount', 'gstAmount', 'roundOff', 'totalAmount', 'cancelDate', 'cancelBy', 'cancelReason'], cancelInvoiceAction: true },
      ] },
    trading: { name: 'Trading', color: '#EA580C', ink: '#C2410C', tint: '#FFEDD5', main: 'counterSales', flow: ['Lead', 'Counter Sale (auto no.)', 'Add Parts Lines', 'Dispatch + Challan', 'Close', 'Invoice to Accounts'],
      menu: [
        { id: 'leads', label: 'Leads', entity: 'leads', filter: { type: 'Trading' }, cols: ['no', 'date', 'customer', 'requirement', 'branch', 'phone', 'type', 'owner', 'status', 'followUpActionDate', 'leadRemarks', 'cancelBy'] },
        { id: 'followups', label: 'Follow Up Leads', entity: 'leads', filter: { type: 'Trading' }, include: (lead) => canCancelLead(lead) && !['Lost', 'Won', 'Order Received', 'Quotation Approved', ...quoteStages].includes(lead.status), tradeAction: 'Follow Up', noAdd: true, empty: 'No leads awaiting follow-up', cols: ['no', 'date', 'customer', 'requirement', 'branch', 'phone', 'type', 'owner', 'status', 'followUpDate', 'followUpRemarks'] },
        ...quoteStages.map(stage => ({ id: stage.toLowerCase().replaceAll(' ', '-'), label: stage, entity: 'leads', filter: { type: 'Trading', status: stage }, include: canCancelLead, tradeAction: stage, noAdd: true, empty: 'No quotations at this stage', cols: ['no', 'customer', 'requirement', 'branch', 'quoteNo', 'quoteDate', 'quoteAmount', 'quotePdf'] })),
        { id: 'pending-create-order', label: 'Pending Create Order', entity: 'leads', filter: { type: 'Trading', status: ['Quotation Approved', 'Order Received'] }, include: (lead) => canCancelLead(lead) && !all('counterSales').some((order) => matchesNo(order.leadNo, lead.no)), tradeAction: 'Create Order', noAdd: true, empty: 'No approved quotations awaiting order creation', cols: ['no', 'date', 'customer', 'requirement', 'branch', 'quoteNo', 'quoteDate', 'quoteAmount'] },
        { id: 'jobs', label: 'Orders', entity: 'counterSales', cols: ['no', 'date', 'leadNo', 'customer', 'branch', 'amount', 'orderDispatchQtySummary', 'status'] },
        { id: 'pending-dispatch', label: 'Pending Dispatch', entity: 'counterSales', filter: { status: ['Open', 'Dispatched'] }, include: (order) => orderHasPendingDispatch(order), dispatchLevel: 'pending', noAdd: true, noChips: true, empty: 'No items awaiting dispatch', cols: ['no', 'date', 'leadNo', 'customer', 'branch', 'pendingDispatchQty'] },
        { id: 'dispatch', label: 'Dispatch Order', entity: 'counterSales', filter: { status: ['Open', 'Dispatched', 'Closed'] }, include: (order) => orderDispatchHistory(order).length > 0 || orderDispatchItems(order).some((line) => Number(line.dispatchQty) > 0), dispatchLevel: 'completed', noAdd: true, empty: 'No dispatched items yet', cols: ['dispatchNo', 'date', 'no', 'leadNo', 'customer', 'branch', 'status'] },
        { id: 'pending-invoice', label: 'Pending Invoice', view: 'tradingInvoices', invoiceMode: 'pending' },
        { id: 'invoice-master', label: 'Invoice Master', view: 'tradingInvoices', invoiceMode: 'master' },
      ] },
    rental: { name: 'Rental', color: '#0D9488', ink: '#0F766E', tint: '#CCFBF1', main: 'rentalJobs',
      menu: [
        { id: 'leads', label: 'Leads', entity: 'leads', filter: { type: 'Rental' }, title: 'Rental Leads', cols: ['no', 'date', 'customer', 'branch', 'phone', 'type', 'owner', 'assignDate', 'assignBy', 'quoteNo', 'quoteDate', 'quoteAmount', 'quotePdf', 'status'] },
        ...quoteStages.map(stage => ({ id: stage.toLowerCase().replaceAll(' ', '-'), label: stage, entity: 'leads', filter: { type: 'Rental' }, include: (lead) => !isCancelledLead(lead) && !isRejectedLead(lead) && (lead.status === stage || (stage === 'Quotation Required' && isUnstartedRentalQuote(lead))), tradeAction: stage, noAdd: true, empty: 'No quotations at this stage', cols: ['no', 'date', 'customer', 'requirement', 'branch', 'quoteNo', 'quoteDate', 'quoteAmount', 'quotePdf'] })),
        { id: 'pending-assign', label: 'Pending Assign Leads', entity: 'leads', filter: { type: 'Rental' }, include: (lead) => !String(lead.visitTo || '').trim() && !isCancelledLead(lead) && !isRejectedLead(lead) && (lead.quoteRequired !== 'Yes' || lead.status === 'Quotation Approved'), noAdd: true, noChips: true, title: 'Pending Assign Leads', cols: ['no', 'date', 'customer', 'branch', 'requirement', 'owner', 'visitTo', 'assignDate', 'assignBy'] },
        { id: 'pending-material-issue', label: 'Pending Rental Issue', rentalView: 'pendingIssue' },
        { id: 'pending-material-returns', label: 'Pending Rental Returns', rentalView: 'pendingReturns' },
        { id: 'materials', label: 'Rental', rentalView: 'materials' },
        { id: 'issue-master', label: 'Issue Master', rentalView: 'issueMaster' },
        { id: 'return-master', label: 'Return Master', rentalView: 'returnMaster' },
        { id: 'pending-invoice', label: 'Pending Invoice', rentalView: 'pendingInvoice' },
        { id: 'invoices', label: 'Invoices', entity: 'invoices', filter: { source: 'Rental' } },
      ] },
    amc: { name: 'AMC', color: '#7C3AED', ink: '#6D28D9', tint: '#EDE9FE', main: 'amcContracts',
      menu: [
        { id: 'calendar', label: 'Calendar', view: 'amcCalendar', entity: 'amcContracts' },
        { id: 'contracts', label: 'AMC Master', entity: 'amcContracts' },
      ] },
    quotations: { name: 'Quotations', color: '#16A34A', ink: '#15803D', tint: '#DCFCE7', main: 'quotations', flow: ['Lead', 'Quotation', 'Sent', 'Follow-up', 'Won → Job Card / Lost'],
      menu: [
        { id: 'dashboard', label: 'Dashboard', view: 'dashboard' },
        { id: 'all', label: 'All Quotations', entity: 'quotations' },
        { id: 'new', label: 'New Quotation', entity: 'quotations', autoNew: true },
        { id: 'followups', label: 'Follow-ups', entity: 'quotations', filter: { status: ['Sent', 'Follow-up'] }, sort: 'followUp' },
        { id: 'templates', label: 'Templates & Terms', entity: 'templates' },
        { id: 'reports', label: 'Reports', view: 'reports', ents: ['quotations', 'leads'] },
      ] },
    masters: { name: 'Masters', color: '#DB2777', ink: '#BE185D', tint: '#FCE7F3', main: null,
      menu: [
        { id: 'dashboard', label: 'All Masters', view: 'masters' },
        { id: 'branches', label: 'Branch', entity: 'branches' },
        { id: 'users', label: 'Users & Roles', entity: 'users' },
        { id: 'customers', label: 'Customer', entity: 'customers' },
        { id: 'items', label: 'Item', entity: 'items' },
        { id: 'rental-items', label: 'Rental Item', entity: 'rentalItems' },
        { id: 'vendors', label: 'Vendors', entity: 'vendors' },
        { id: 'templates', label: 'Print & WhatsApp Templates', entity: 'templates' },
        { id: 'settings', label: 'Settings', view: 'orgSettings' },
      ] },
  };
  const BUSINESS_LINES = ['service', 'trading', 'rental'];
  const HOME_TILES = [
    ...BUSINESS_LINES.map((key) => ({ key, label: M[key].name, href: '#/' + key, color: M[key].color })),
    { key: 'amc', label: 'AMC', href: '#/amc/calendar', color: M.amc.color },
    { key: 'quotations', label: 'Quotation', href: '#/quotations/all', color: M.quotations.color },
    { key: 'masters', label: 'Master', href: '#/masters', color: M.masters.color },
  ];

  // ---------- store: MySQL database through api/ ----------
  const KEY = 'maxdg:';
  const cache = {};   // ent -> records, newest first
  const synced = {};  // ent -> { id: json } as last sent to the server
  let staffLogins = {};
  let ME = null; let ONLINE = false;
  function all(ent) { return cache[ent] || (cache[ent] = []); }
  async function api(r, body, form) {
    const opt = { method: body || form ? 'POST' : 'GET', credentials: 'same-origin', headers: {} };
    if (form) opt.body = form; else if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    const res = await fetch('api/?r=' + r, opt);
    let data = {}; try { data = await res.json(); } catch (e) { /* not json */ }
    if (res.status === 401 && r !== 'login' && r !== 'setup') { ONLINE = false; ME = null; authScreen(false, 'Your session ended. Please sign in again.'); throw new Error('login'); }
    if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
    return data;
  }
  // every change is queued and sent to the server in small batches
  let queue = []; let flushing = false; let flushTimer = null;
  function persist(ent) {
    if (!ONLINE) return;
    const prev = synced[ent] || (synced[ent] = {}); const seen = new Set();
    all(ent).forEach((r) => { if (!r || !r.id) return; seen.add(r.id); const j = JSON.stringify(r); if (prev[r.id] !== j) { prev[r.id] = j; queue.push({ ent, id: r.id }); } });
    Object.keys(prev).forEach((id) => { if (!seen.has(id)) { delete prev[id]; queue.push({ ent, id, del: true }); } });
    clearTimeout(flushTimer); flushTimer = setTimeout(flush, 30);
  }
  async function uploadData(dataUrl, name) {
    const blob = await (await fetch(dataUrl)).blob(); const fd = new FormData();
    fd.append('file', blob, name || ('file.' + ((blob.type.split('/')[1]) || 'bin')));
    return (await api('upload', null, fd)).url;
  }
  // photos / PDFs picked in the browser are uploaded as files; the record keeps only their URL
  async function externalize(rec) {
    let changed = false;
    const walk = async (x) => {
      for (const k of Object.keys(x)) {
        const v = x[k];
        if (typeof v === 'string' && v.startsWith('data:')) { x[k] = await uploadData(v); changed = true; } else if (v && typeof v === 'object') await walk(v);
      }
    };
    for (const k of Object.keys(rec)) {
      const v = rec[k]; if (typeof v !== 'string') continue;
      if (v.startsWith('data:')) { rec[k] = await uploadData(v, rec[k + 'Name']); changed = true; }
      else if ((v.startsWith('[') || v.startsWith('{')) && v.includes('"data:')) { let o; try { o = JSON.parse(v); } catch (e) { continue; } await walk(o); rec[k] = JSON.stringify(o); changed = true; }
    }
    return changed;
  }
  async function flush() {
    if (flushing || !queue.length || !ONLINE) return; flushing = true; setSync('saving');
    const batch = queue; queue = [];
    const map = new Map(); batch.forEach((o) => map.set(o.ent + '|' + o.id, o));
    try {
      const ops = [];
      for (const o of map.values()) {
        if (o.del) { ops.push({ ent: o.ent, id: o.id, del: true }); continue; }
        const rec = all(o.ent).find((r) => r.id === o.id); if (!rec) continue;
        if (await externalize(rec)) synced[o.ent][rec.id] = JSON.stringify(rec);
        ops.push({ ent: o.ent, id: rec.id, data: rec });
      }
      for (let i = 0; i < ops.length; i += 200) await api('save', { ops: ops.slice(i, i + 200) });
      setSync('ok');
    } catch (e) {
      queue = batch.concat(queue); setSync('error');
      if (e.message !== 'login') { toast('Could not save to the server — retrying. Please check your internet.'); setTimeout(flush, 8000); }
    } finally { flushing = false; if (queue.length && ONLINE) setTimeout(flush, 30); }
  }
  async function waitForRecordSave(ent, id, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    const hasPending = () => queue.some((op) => op.ent === ent && op.id === id);
    while (Date.now() < deadline) {
      if (!ONLINE) return false;
      if (!hasPending() && !flushing) return true;
      if (!flushing) await flush();
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return !hasPending() && !flushing;
  }
  function setSync(state) {
    let el = $('#sync'); if (!el) { el = document.createElement('div'); el.id = 'sync'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.className = 'sync ' + state; el.textContent = state === 'saving' ? 'Saving…' : state === 'error' ? 'Not saved — retrying' : 'Saved';
    clearTimeout(setSync.t); if (state === 'ok') setSync.t = setTimeout(() => { el.className = 'sync'; }, 1500);
  }
  window.addEventListener('beforeunload', (e) => { if (queue.length || flushing) { e.preventDefault(); e.returnValue = ''; } });
  function nextNo(ent, rec) {
    const cfg = E[ent]; const p = cfg.prefix; if (!p) return '';
    const f = fy(rec.date || rec.startDate);
    const br = rec.branch ? ((all('branches').find((b) => b.name === rec.branch) || {}).code || '') : '';
    const isTradingNumber = ent === 'counterSales' || (ent === 'challans' && rec.type === 'Trading') || (ent === 'invoices' && rec.source === 'Trading');
    const isRentalIssue = ent === 'challans' && rec.type === 'Rental' && rec.materialType !== 'Return';
    const base = isRentalIssue ? `M/${f}/` : cfg.fmt ? cfg.fmt(f) : `${br && !isTradingNumber ? br.toUpperCase() + '/' : ''}${p}/${f}/`;
    const max = all(ent).reduce((m, r) => { const n = r.no || ''; return n.startsWith(base) ? Math.max(m, parseInt(n.slice(base.length), 10) || 0) : m; }, 0);
    return base + String(max + 1).padStart(4, '0');
  }
  function insert(ent, rec, silent) {
    rec.id = uid(); rec.createdAt = new Date().toISOString();
    (E[ent].fields || []).forEach((f) => { if (rec[f.k] == null && f.def != null) rec[f.k] = typeof f.def === 'function' ? f.def() : f.def; });
    rec.no = rec.no || nextNo(ent, rec);
    all(ent).unshift(rec); persist(ent);
    if (!silent) afterSave(ent, rec, null);
    return rec;
  }
  function update(ent, id, patch) {
    const list = all(ent); const i = list.findIndex((r) => r.id === id); if (i < 0) return null;
    const before = { ...list[i] }; list[i] = { ...list[i], ...patch }; persist(ent);
    afterSave(ent, list[i], before); return list[i];
  }
  function remove(ent, id) {
    const removed = all(ent).find((record) => record.id === id);
    cache[ent] = all(ent).filter((record) => record.id !== id); persist(ent);
    if (ent === 'counterSales' && removed) {
      const lead = all('leads').find((entry) => entry.type === 'Trading' && matchesNo(removed.leadNo, entry.no) && matchesNo(entry.jobNo, removed.no));
      if (lead) {
        const other = all('counterSales').find((order) => matchesNo(order.leadNo, lead.no));
        update('leads', lead.id, { jobNo: other?.no || '' });
      }
    }
  }
  const byNoPrefix = (ent, val) => all(ent).find((r) => val && (val === r.no || val.startsWith(r.no + ' ')));
  const byLabel = (ent, val) => all(ent).find((r) => val && E[ent].label(r) === val);

  // ---------- workflow automation (from the process notes) ----------
  function afterSave(ent, rec, before) {
    const changed = (k) => !before || before[k] !== rec[k];
    const cfg = E[ent];
    if (ent === 'leads' && rec.type === 'Service' && changed('status') && ['Cancelled', 'Rejected'].includes(rec.status)) {
      all('serviceJobs').filter((job) => matchesNo(job.leadNo, rec.no) || matchesNo(rec.jobNo, job.no)).forEach((job) => { if (job.status !== 'Complete') setField('serviceJobs', job.id, 'status', 'Complete'); });
    }
    if (cfg.invoiceOn && rec.status === cfg.invoiceOn.status && changed('status') && !rec.invoiceNo) {
      const jobNo = cfg.invoiceOn.job ? cfg.invoiceOn.job(rec) : rec.no;
      const inv = insert('invoices', { date: today(), source: cfg.invoiceOn.source, jobNo, customer: rec.customer || (byNoPrefix('rentalJobs', jobNo) || {}).customer || '', branch: rec.branch || '', taxable: String(cfg.invoiceOn.amount(rec)), gstRate: '18', status: 'Draft' }, true);
      const list = all(ent); const i = list.findIndex((r) => r.id === rec.id); list[i].invoiceNo = inv.no; persist(ent);
      toast(`Draft invoice ${inv.no} sent to Accounts`);
    }
    if (cfg.challanOn && rec.status === cfg.challanOn.status && changed('status') && !rec.challanNo && !(ent === 'counterSales' && parseLines(rec.dispatchHistory).length)) {
      const dc = insert('challans', { date: today(), type: cfg.challanOn.type, jobNo: rec.no, customer: rec.customer, items: rec.items || '', status: 'Dispatched' }, true);
      setField(ent, rec.id, 'challanNo', dc.no); toast(`Delivery challan ${dc.no} created`);
    }
    if (ent === 'leads' && rec.quoteRequired === 'Yes' && !quoteStages.includes(rec.status) && (before?.quoteRequired !== 'Yes' || isUnstartedServiceQuote(rec) || isUnstartedRentalQuote(rec))) {
      if (rec.type === 'Trading' && canCancelLead(rec)) setField(ent, rec.id, 'status', 'Quotation Required');
      if (rec.type === 'Service' && !isCancelledLead(rec)) setField(ent, rec.id, 'status', 'Quotation Required');
      if (rec.type === 'Rental' && !isCancelledLead(rec)) setField(ent, rec.id, 'status', 'Quotation Required');
    }
    if (ent === 'leads' && rec.type === 'Service' && String(rec.visitTo || '').trim() && canCancelLead(rec) && (rec.quoteRequired !== 'Yes' || rec.status === 'Quotation Approved')) {
      const job = insert('serviceJobs', { ...leadSeed(rec), jobType: 'Breakdown', status: 'Open' }, true);
      setField('leads', rec.id, 'jobNo', job.no); setField('leads', rec.id, 'status', 'Won');
    }
    if (ent === 'rentalJobs') {
      if (!before) {
        const unit = byLabel('fleet', rec.dgUnit);
        const dc = insert('challans', { date: rec.startDate || today(), type: 'Rental', jobNo: rec.no, customer: rec.customer, items: `Rental DG set ${rec.dgUnit || ''}`, returnable: 'Yes', status: 'Dispatched' }, true);
        setField(ent, rec.id, 'challanNo', dc.no);
        if (unit) { setField('fleet', unit.id, 'status', 'On Rent'); setField('fleet', unit.id, 'location', rec.site || rec.customer || ''); }
        toast(`Delivery challan ${dc.no} created automatically · DG set marked On Rent`);
      }
    }
    if (ent === 'returns' && !before) {
      const job = byNoPrefix('rentalJobs', rec.rentalJob);
      if (job) {
        setField('rentalJobs', job.id, 'status', 'Returned');
        const unit = byLabel('fleet', job.dgUnit);
        if (unit) { setField('fleet', unit.id, 'status', rec.condition === 'Major Damage' ? 'Under Maintenance' : 'Available'); setField('fleet', unit.id, 'location', unit.branch || 'Yard'); if (rec.closingHours) setField('fleet', unit.id, 'hourMeter', rec.closingHours); }
        const ch = all('challans').find((c) => c.jobNo === job.no && c.type === 'Rental'); if (ch) setField('challans', ch.id, 'status', 'Returned');
        toast(`${job.no} marked Returned · DG set back in fleet`);
      }
    }
    if (ent === 'fleetMaint' && changed('status')) {
      const unit = byLabel('fleet', rec.dgUnit);
      if (unit && unit.status !== 'On Rent') setField('fleet', unit.id, 'status', rec.status === 'Done' ? 'Available' : 'Under Maintenance');
    }
    if (!before && rec.leadNo && ['serviceJobs', 'counterSales', 'rentalJobs', 'amcContracts'].includes(ent)) {
      const lead = byNoPrefix('leads', rec.leadNo); if (lead && (!lead.jobNo || (ent === 'counterSales' && lead.type === 'Trading' && !leadJobs(lead).some(({ job }) => matchesNo(lead.jobNo, job.no))))) setField('leads', lead.id, 'jobNo', rec.no);
    }
    if (ent === 'fsr' && !before) {
      const job = byNoPrefix('serviceJobs', rec.jobNo);
      if (job && job.status === 'Open') toast(`FSR saved · ${job.no} can now be marked Complete`);
    }
    if (ent === 'amcContracts' && !before && rec.startDate && rec.endDate && +rec.visits > 0) {
      const s = new Date(rec.startDate), e = new Date(rec.endDate), n = +rec.visits; const step = (e - s) / n;
      for (let i = 0; i < n; i++) { const d = new Date(+s + step * (i + 0.5)); insert('pmVisits', { contract: E.amcContracts.label(rec), customer: rec.customer, dueDate: d.toISOString().slice(0, 10), status: 'Scheduled' }, true); }
      toast(`${n} PM visits scheduled for ${rec.no}`);
    }
    if (ent === 'stockAdjust' && rec.status === 'Approved' && changed('status')) {
      const it = byLabel('items', rec.item); if (it) { setField('items', it.id, 'stock', String((+it.stock || 0) + (+rec.qty || 0))); toast('Stock updated'); }
    }
  }
  function setField(ent, id, k, v) { const list = all(ent); const r = list.find((x) => x.id === id); if (r) { r[k] = v; persist(ent); } }

  // default Job Items for a job made from a lead
  function leadItems(lead) {
    const items = []; const item = (task, assignee) => ({ task, assigned: today(), assignee: assignee || '', completed: '', remarks: '' });
    if (lead.visitTo) items.push(item('Visit', lead.visitTo));
    if (lead.chargeable === 'Yes') items.push(item('Service Charge Bill', ''));
    return items;
  }
  function leadSeed(lead) {
    return { leadNo: E.leads.label(lead), customer: lead.customer, branch: lead.branch, date: today(), engineer: lead.visitTo, site: lead.address, complaint: [lead.requirement, lead.engineSerial && `Engine serial: ${lead.engineSerial}`, lead.kva && `${lead.kva} kVA`, lead.make, lead.chargeable && `Service charges applicable: ${lead.chargeable}`].filter(Boolean).join('\n'), subtasks: JSON.stringify(leadItems(lead)) };
  }
  function convertLead(lead) {
    if (lead.type === 'AMC' || !canCancelLead(lead) || ['Won', 'Lost'].includes(lead.status)) return;
    const map = { Service: ['serviceJobs', 'service', 'jobs'], Trading: ['counterSales', 'trading', 'jobs'], Rental: ['rentalJobs', 'rental', 'jobs'] };
    const [ent, mod, view] = map[lead.type] || map.Service;
    update('leads', lead.id, { status: 'Won' });
    const seed = leadSeed(lead);
    closeDrawer();
    pending = () => openForm(ent, null, seed, `Converted from ${lead.no}. Fill the remaining details and save.`);
    const target = `#/${mod}/${view}`;
    if (location.hash === target) route(); else location.hash = target;
  }

  // ---------- rendering ----------
  function enableTableDragScroll(root = document) {
    const wrappers = [];
    if (root?.matches?.('.tbl-wrap:not([data-drag-scroll])')) wrappers.push(root);
    wrappers.push(...(root?.querySelectorAll?.('.tbl-wrap:not([data-drag-scroll])') || []));
    wrappers.forEach((el) => {
      el.dataset.dragScroll = '1';
      let dragging = false; let pressed = false; let startX = 0; let startScroll = 0;
      const ignore = (target) => {
        const element = target?.nodeType === 1 ? target : target?.parentElement;
        return !!element?.closest('input,button,select,textarea,a');
      };
      const moveDrag = (event) => {
        if (!pressed) return;
        const distance = event.clientX - startX;
        if (!dragging && Math.abs(distance) < 6) return;
        if (!dragging) { dragging = true; el.classList.add('dragging'); }
        el.scrollLeft = startScroll - distance;
        event.preventDefault();
      };
      const stopDrag = () => {
        if (!pressed) return;
        pressed = false; dragging = false; el.classList.remove('dragging');
        document.removeEventListener('mousemove', moveDrag);
        document.removeEventListener('mouseup', stopDrag);
        window.removeEventListener('blur', stopDrag);
      };
      el.addEventListener('mousedown', (event) => {
        if (event.button !== 0 || ignore(event.target)) return;
        pressed = true; startX = event.clientX; startScroll = el.scrollLeft;
        document.addEventListener('mousemove', moveDrag);
        document.addEventListener('mouseup', stopDrag);
        window.addEventListener('blur', stopDrag);
      });
      el.addEventListener('wheel', (event) => {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && el.scrollWidth > el.clientWidth) {
          el.scrollLeft += event.deltaY; event.preventDefault();
        }
      }, { passive: false });
    });
  }

  if (document.body) {
    enableTableDragScroll(document.body);
    const tableDragObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => mutation.addedNodes.forEach((node) => {
        if (node.nodeType === 1) enableTableDragScroll(node);
      }));
    });
    tableDragObserver.observe(document.body, { childList: true, subtree: true });
  }

  const app = () => $('#app');
  function topbar(mod) {
    const m = mod && M[mod];
    return `<header class="topbar"><div class="topbar-in">
      ${m ? `<button class="menu-btn" type="button" aria-label="Open menu" data-act="menu"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg></button>` : ''}
      <a class="brand" href="#/"><span class="logo">DG</span><span class="brand-name">DG Set ERP${m ? ` <span class="crumb">/ ${esc(m.name)}</span>` : ''}</span></a>
      <button type="button" class="avatar" data-act="logout" aria-label="Log out ${esc(ME ? ME.name || ME.username : '')}" title="Log out ${esc(ME ? ME.name || ME.username : '')}">${esc(((ME && (ME.name || ME.username)) || 'U').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</button>
    </div></header>`;
  }

  function homeTiles(tiles) {
    return `<nav class="tiles" aria-label="Modules">${tiles.map(({ key, label, href, color }) => `<a class="tile" href="${href}" style="background:${color}"><span class="tile-ic">${svg(key, 30)}</span><span class="tile-name">${esc(label)}</span></a>`).join('')}</nav>`;
  }

  function renderHome() {
    document.title = 'Max DG Power — DG Set ERP';
    app().innerHTML = topbar() + `<main class="home">
      <div class="home-head"><span class="muted">Welcome back</span>
        <a class="btn btn-primary" href="#/new-lead">+ New Lead</a></div>
      ${homeTiles(HOME_TILES)}
    </main>`;
  }

  function renderNewLeadChooser() {
    const title = 'New Lead';
    document.title = `${title} — DG Set ERP`;
    const tiles = BUSINESS_LINES.map((key) => ({
      key,
      label: M[key].name,
      color: M[key].color,
      href: `#/leads/${key}?new=1`,
    }));
    app().innerHTML = topbar() + `<main class="home">
      <div class="home-head"><h1>${title}</h1><a class="btn" href="#/">← Home</a></div>
      ${homeTiles(tiles)}
    </main>`;
  }

  const mobileMenu = window.matchMedia('(max-width:860px)');
  const sidebarPreferenceKey = KEY + 'sidebar-hidden';
  let sidebarHidden = false;
  try { sidebarHidden = localStorage.getItem(sidebarPreferenceKey) === '1'; } catch (e) { /* optional preference */ }

  function syncSidebarButton() {
    const button = $('#module-menu-toggle');
    if (!button) return;
    const expanded = mobileMenu.matches ? $('#side').classList.contains('open') : !sidebarHidden;
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', expanded ? 'Hide left menu' : 'Show left menu');
    button.title = expanded ? 'Hide left menu' : 'Show left menu';
  }

  mobileMenu.addEventListener('change', () => {
    $('#side')?.classList.remove('open');
    $('#scrim')?.classList.remove('open');
    syncSidebarButton();
  });

  function listRecords(item) {
    return all(item.entity).filter(record => matches(record, item.filter) && (!item.include || item.include(record)));
  }

  const pendingMaterialQty = (row) => Math.max(0, row.issue - row.returned - row.invoiced);
  function pendingInvoiceMaterials() {
    const materialByJob = new Map();
      all('challans').filter((c) => c.jobNo).forEach((c) => {
        const job = all('serviceJobs').find((j) => c.jobNo === j.no || String(c.jobNo).startsWith(j.no + ' '));
        if (!job) return;
        const items = materialByJob.get(job.no) || new Map();
        const lines = parseLines(c.lines);
        (lines.length ? lines : [{ item: c.items || '—', unit: '', qty: 0 }]).forEach((line) => {
          const key = (line.item || '—') + '|' + (line.unit || '');
          const value = items.get(key) || { item: line.item || '—', unit: line.unit || '', issue: 0, returned: 0, invoiced: 0 };
          if (c.materialType === 'Return') value.returned += Number(line.qty) || 0;
          else value.issue += Number(line.qty) || 0;
          items.set(key, value);
        });
        materialByJob.set(job.no, items);
      });
      all('invoices').forEach((invoice) => {
        if (invoice.status === 'Cancelled') return;
        const items = materialByJob.get(invoice.jobNo);
        if (!items) return;
        let lines = [];
        try { lines = JSON.parse(invoice.materialInvoiceLines || '[]'); } catch (e) { /* legacy invoice */ }
        if (!Array.isArray(lines)) return;
        lines.forEach((line) => {
          const value = items.get((line.item || '') + '|' + (line.unit || ''));
          if (value) value.invoiced += Number(line.qty) || 0;
        });
      });
    return materialByJob;
  }

  function tradingDispatchEntries(order) {
    const history = orderDispatchHistory(order);
    if (history.length) {
      const challans = all('challans').filter((c) => c.type === 'Trading' && c.jobNo === order.no);
      const sameLines = (entry, challan) => {
        const left = parseLines(entry.items), right = parseLines(challan.lines);
        return left.length === right.length && left.every((line) => right.some((item) => item.item === line.item && (item.unit || '') === (line.unit || '') && Number(item.qty) === Number(line.dispatchQty ?? line.qty)));
      };
      return history.map((entry) => {
        if (entry.challanNo) return entry;
        const candidates = challans.filter((challan) => sameLines(entry, challan));
        const matches = history.filter((record) => candidates.length === 1 && sameLines(record, candidates[0]));
        return candidates.length === 1 && matches.length === 1 ? { ...entry, challanNo: candidates[0].no } : entry;
      });
    }
    const lines = orderDispatchItems(order).filter((line) => Number(line.dispatchQty) > 0);
    return lines.length ? [{ date: order.dispatchDate || order.date, dispatchBy: order.dispatchBy || '', items: lines }] : [];
  }


  function rentalLeadForNo(value) {
    const raw = String(value || '').trim();
    return all('leads').find((lead) => lead.type === 'Rental' && (raw === lead.no || raw === E.leads.label(lead) || raw.startsWith(String(lead.no || '') + ' '))) || null;
  }
  function rentalIssueRecords() {
    return all('challans').filter((row) => row.type === 'Rental' && row.materialType !== 'Return' && rentalLeadForNo(row.jobNo));
  }
  function rentalReturnRecords() {
    return all('challans').filter((row) => row.type === 'Rental' && row.materialType === 'Return' && rentalLeadForNo(row.jobNo));
  }
  function rentalReturnedQtyForIssue(issue, item, unit) {
    const lead = rentalLeadForNo(issue?.jobNo); if (!lead || !item) return 0;
    return all('challans').filter((record) => record.type === 'Rental' && record.materialType === 'Return' && record.status !== 'Cancelled' && rentalLeadForNo(record.jobNo)?.id === lead.id)
      .flatMap((record) => parseLines(record.lines))
      .filter((line) => String(line.item || '') === String(item) && String(line.unit || '') === String(unit || ''))
      .reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
  }
  function rentalIssueHasReturns(issue) {
    let lines = parseLines(issue?.lines);
    if (!lines.length && issue?.items) lines = [{ item: issue.items, unit: issue.unit || '' }];
    return lines.some((line) => rentalReturnedQtyForIssue(issue, line.item, line.unit) > 0);
  }
  function rentalIssuedMaterialRows() {
    return rentalIssueRecords().flatMap((issue) => {
      const lead = rentalLeadForNo(issue.jobNo); if (!lead) return [];
      let lines = parseLines(issue.lines);
      if (!lines.length && issue.items) lines = [{ item: issue.items, qty: issue.qty, unit: issue.unit, remarks: issue.remarks }];
      return lines.map((line) => ({ issue, lead, line }));
    });
  }
  function rentalInvoiceMaterialSummaryHtml(jobNo) {
    const lead = rentalLeadForNo(jobNo);
    const rows = lead ? rentalMaterialBalances().filter((row) => row.lead.id === lead.id && row.issued > 0) : [];
    let savedLines = [];
    try { savedLines = JSON.parse(cur.materialInvoiceLines || '[]'); } catch (e) {}
    if (!Array.isArray(savedLines)) savedLines = [];
    if (!rows.length) return '<div class="jobinfo"><div class="empty">No issued rental materials found for this lead.</div></div>';
    return `<div class="jobinfo"><h3 class="infoh">Rental Materials</h3><div class="table-wrap rental-invoice-table-wrap"><table class="data-table rental-invoice-table"><colgroup><col style="width:13%"><col style="width:5%"><col style="width:5.5%"><col style="width:6%"><col style="width:10%"><col style="width:10%"><col style="width:9.5%"><col style="width:11%"><col style="width:9%"><col style="width:10%"><col style="width:11%"></colgroup><thead><tr><th>Rental</th><th>Issue</th><th>Return</th><th>Pending</th><th>Invoice Qty</th><th>Rate</th><th>No of Days</th><th>Amount</th><th>GST %</th><th>GST Amount</th><th>Total</th></tr></thead><tbody>${rows.map((row) => {
      const saved = savedLines.find((line) => line.item === row.item && String(line.unit || '') === String(row.unit || ''));
      const qty = saved ? (saved.qty ?? 0) : row.invoiceBalance;
      const rate = saved ? (Number(saved.rate) || row.rate) : row.rate;
      const days = Number(saved?.days) || Number(row.days) || 1;
      const gstRate = Number(saved?.gstRate ?? cur.gstRate ?? 18);
      const amount = Math.round((Number(qty) || 0) * (Number(rate) || 0) * days * 100) / 100;
      const gstAmount = Math.round(amount * gstRate) / 100;
      return `<tr><td>${esc(row.item)}${row.unit ? ` (${esc(row.unit)})` : ''}</td><td>${esc(row.issued)}</td><td>${esc(row.returned)}</td><td>${esc(row.returnBalance)}</td><td><input class="material-invoice-qty" type="number" min="0" max="${esc(row.invoiceBalance + (Number(saved?.qty) || 0))}" step="any" data-item="${esc(row.item)}" data-unit="${esc(row.unit)}" value="${esc(qty)}"${cur.invoiceReadOnly ? ' readonly' : ''}></td><td><input class="material-invoice-rate" type="number" step="any" value="${esc(rate)}" readonly></td><td><input class="material-invoice-days" type="number" step="any" value="${esc(days)}" readonly></td><td class="material-invoice-amount">${amount.toFixed(2)}</td><td><select class="material-invoice-gst native-select" aria-label="GST percentage for ${esc(row.item)}"${cur.invoiceReadOnly ? ' disabled' : ''}>${O.gst.map((rate) => `<option value="${esc(rate)}"${Number(rate) === gstRate ? ' selected' : ''}>${esc(rate)}%</option>`).join('')}</select></td><td class="material-invoice-gst-amount">${gstAmount.toFixed(2)}</td><td class="material-invoice-total">${(amount + gstAmount).toFixed(2)}</td></tr>`;
    }).join('')}</tbody></table></div></div>`;
  }
  function rentalMaterialBalances() {
    const map = new Map();
    const get = (lead, line) => {
      const key = lead.no + '\u001f' + String(line.item || '') + '\u001f' + String(line.unit || '');
      if (!map.has(key)) map.set(key, { lead, item: line.item || '—', unit: line.unit || '', issued: 0, returned: 0, invoiced: 0, returnableIssued: 0, rate: 0, days: 0, amount: 0 });
      return map.get(key);
    };
    all('challans').filter((row) => row.type === 'Rental' && row.status !== 'Cancelled').forEach((row) => {
      const lead = rentalLeadForNo(row.jobNo); if (!lead) return;
      const lines = parseLines(row.lines);
      (lines.length ? lines : [{ item: row.items || '', qty: 0, unit: '' }]).forEach((line) => {
        const bal = get(lead, line); const qty = Number(line.qty) || 0;
        if (row.materialType === 'Return') bal.returned += qty;
        else {
          bal.issued += qty;
          bal.returnableIssued += qty;
          const item = all('items').find((record) => E.items.label(record) === line.item || record.name === line.item);
          bal.rate = Number(line.rate) || bal.rate || Number(item && item.price) || 0;
          bal.days = Number(line.days) || bal.days || 1;
          bal.amount += Number(line.amount) || qty * (Number(line.rate) || bal.rate) * (Number(line.days) || 1);
        }
      });
    });
    all('invoices').filter((invoice) => invoice.source === 'Rental' && invoice.status !== 'Cancelled').forEach((invoice) => {
      const lead = rentalLeadForNo(invoice.jobNo); if (!lead) return;
      let lines = [];
      try { lines = JSON.parse(invoice.materialInvoiceLines || '[]'); } catch (e) {}
      if (!Array.isArray(lines)) return;
      lines.forEach((line) => { const bal = get(lead, line); bal.invoiced += Number(line.qty) || 0; });
    });
    return [...map.values()].map((row) => Object.assign(row, { returnBalance: Math.max(0, row.returnableIssued - row.returned), invoiceBalance: Math.max(0, row.issued - row.invoiced) }));
  }
  function rentalPendingIssueLeads() {
    const issued = new Set(rentalIssueRecords().filter((row) => row.status !== 'Cancelled').map((row) => rentalLeadForNo(row.jobNo)).filter(Boolean).map((lead) => lead.id));
    return all('leads').filter((lead) => lead.type === 'Rental' && !!String(lead.visitTo || '').trim() && !isCancelledLead(lead) && !isRejectedLead(lead) && (lead.quoteRequired !== 'Yes' || lead.status === 'Quotation Approved') && !issued.has(lead.id));
  }
  function rentalPendingReturnRows() {
    return rentalMaterialBalances().filter((row) => row.returnBalance > 0);
  }
  function rentalReturnSummaryHtml(jobNo) {
    const lead = rentalLeadForNo(jobNo);
    const lines = lead ? rentalMaterialBalances().filter((row) => row.lead.id === lead.id && row.issued > 0) : [];
    return '<div class="tbl-wrap"><table class="cards"><thead><tr><th>Rental Item</th><th>Issue Qty</th><th>Return Qty</th><th>Pending Return Qty</th><th>Unit</th></tr></thead><tbody>' + (lines.map((row) => '<tr><td>' + esc(row.item) + '</td><td>' + row.issued + '</td><td>' + row.returned + '</td><td><strong>' + row.returnBalance + '</strong></td><td>' + esc(row.unit || '—') + '</td></tr>').join('') || '<tr><td colspan="5">No issued material found.</td></tr>') + '</tbody></table></div>';
  }
  function rentalPendingReturnLeadRows() {
    const grouped = new Map();
    rentalMaterialBalances().filter((row) => row.returnableIssued > 0).forEach((row) => {
      const current = grouped.get(row.lead.id) || { lead: row.lead, issued: 0, returned: 0, balance: 0, lines: [] };
      current.issued += Number(row.returnableIssued) || 0;
      current.returned += Number(row.returned) || 0;
      current.balance += Number(row.returnBalance) || 0;
      if (row.returnBalance > 0) current.lines.push({ item: row.item, unit: row.unit || '', issueQty: row.returnableIssued, qty: row.returnBalance, rate: row.rate, days: row.days || 1, amount: Math.round((row.amount || (row.returnableIssued * row.rate * (row.days || 1))) * 100) / 100, remarks: '' });
      grouped.set(row.lead.id, current);
    });
    return [...grouped.values()].filter((row) => row.balance > 0);
  }
  function rentalPendingInvoiceRows() {
    const grouped = new Map();
    rentalMaterialBalances().filter((row) => row.invoiceBalance > 0).forEach((row) => {
      const current = grouped.get(row.lead.id) || { lead: row.lead, lines: [], amount: 0 };
      const material = all('items').find((it) => E.items.label(it) === row.item || it.name === row.item);
      const rate = row.rate || Number(material && material.price) || 0;
      const days = Number(row.days) || 1;
      current.lines.push({ item: row.item, unit: row.unit, qty: row.invoiceBalance, rate, days, amount: Math.round(row.invoiceBalance * rate * days * 100) / 100 });
      current.amount += row.invoiceBalance * rate * days;
      grouped.set(row.lead.id, current);
    });
    return [...grouped.values()].map((row) => Object.assign(row, { amount: Math.round(row.amount * 100) / 100 }));
  }
  function rentalCount(view) {
    if (view === 'materials' || view === 'issueMaster') return rentalIssueRecords().length;
    if (view === 'returnMaster') return rentalReturnRecords().length;
    if (view === 'pendingIssue') return rentalPendingIssueLeads().length;
    if (view === 'pendingReturns') return rentalPendingReturnLeadRows().length;
    if (view === 'pendingInvoice') return rentalPendingInvoiceRows().length;
    return 0;
  }
  function rentalInvoiceLineEditor(data, readOnly) {
    let lines = [];
    try { lines = JSON.parse(data.materialInvoiceLines || '[]'); } catch (e) {}
    if (!Array.isArray(lines)) lines = [];
    const body = lines.map((line) => {
      const qty = Number(line.qty) || 0, rate = Number(line.rate) || 0;
      return '<tr><td>' + esc(line.item || '') + '</td><td>' + esc(line.unit || '—') + '</td><td><input class="material-invoice-qty" type="number" value="' + qty + '" data-item="' + esc(line.item || '') + '" data-unit="' + esc(line.unit || '') + '" readonly></td><td><input class="material-invoice-rate" type="number" step="any" value="' + rate + '"' + (readOnly ? ' readonly' : '') + '></td><td class="material-invoice-amount">' + (Math.round(qty * rate * 100) / 100).toFixed(2) + '</td></tr>';
    }).join('');
    return '<section class="fld wide"><label>Issued materials</label><div class="tbl-wrap"><table class="cards"><thead><tr><th>Material</th><th>Unit</th><th>Qty</th><th>Rate (₹)</th><th>Amount (₹)</th></tr></thead><tbody>' + body + '</tbody></table></div></section>';
  }
  function viewRentalCustom(main, item) {
    let page = 1; const pageSize = 20;
    const view = item.rentalView;
    const title = view === 'materials' ? 'Rental' : view === 'issueMaster' ? 'Issue Master' : view === 'returnMaster' ? 'Return Master' : view === 'pendingIssue' ? 'Pending Rental Issue' : view === 'pendingReturns' ? 'Pending Rental Returns' : 'Pending Invoice';
    let rentalCustomer = '', rentalBranch = '', rentalSource = '', rentalFrom = '', rentalTo = '', rentalGroup = '';
    const rentalFiltered = (entries, leadOf, recordOf) => entries.filter((entry) => {
      const lead = leadOf(entry); const record = recordOf(entry); if (!lead) return false;
      const date = String(record.date || '').slice(0, 10);
      return (!rentalCustomer || lead.customer === rentalCustomer) && (!rentalBranch || lead.branch === rentalBranch) && (!rentalSource || lead.source === rentalSource) && (!rentalFrom || date >= rentalFrom) && (!rentalTo || date <= rentalTo);
    }).slice().sort((a, b) => {
      if (!rentalGroup) return 0; const la = leadOf(a), lb = leadOf(b), ra = recordOf(a), rb = recordOf(b);
      const key = (lead, rec) => rentalGroup === 'customer' ? lead.customer : rentalGroup === 'branch' ? lead.branch : rentalGroup === 'status' ? rec.status : rec.date;
      return String(key(la, ra) || '').localeCompare(String(key(lb, rb) || ''), undefined, { numeric: true });
    });
    const draw = () => {
      let headers = [], rows = [];
      if (view === 'materials') {
        headers = ['Issue Date', 'Issue No.', 'Lead No.', 'Customer', 'Branch', 'Total Returned / Issued', 'Issue By'];
        const balances = rentalMaterialBalances();
        rows = rentalFiltered(rentalIssueRecords(), (x) => rentalLeadForNo(x.jobNo), (x) => x).map((issue) => {
          const lead = rentalLeadForNo(issue.jobNo); if (!lead) return '';
          let lines = parseLines(issue.lines);
          if (!lines.length && issue.items) lines = [{ item: issue.items, qty: issue.qty, unit: issue.unit, remarks: issue.remarks }];
          const details = lines.map((line) => {
            const balance = balances.find((row) => row.lead.id === lead.id && row.item === (line.item || '—') && row.unit === (line.unit || '')) || {};
            const issued = Number(line.qty) || 0; const returned = Number(balance.returned) || 0;
            return { line, issued, returned, balance: Math.max(0, issued - returned) };
          });
          const totalIssued = details.reduce((sum, row) => sum + row.issued, 0);
          const totalReturned = details.reduce((sum, row) => sum + row.returned, 0);
          const detail = '<tr class="rental-issue-detail" hidden><td colspan="7"><div class="tbl-wrap"><table class="cards"><thead><tr><th>Rental Item</th><th>Issue Qty</th><th>Rate</th><th>No of Days</th><th>Amount</th><th>Return Qty</th><th>Balance Qty</th><th>Unit</th><th>Remarks</th></tr></thead><tbody>' + (details.map(({ line, issued, returned, balance }) => { const rate = Number(line.rate) || 0; const days = line.days ?? ''; const amount = Number(line.amount) || Math.round(issued * rate * (Number(days) || 1) * 100) / 100; return '<tr><td>' + esc(line.item || '—') + '</td><td>' + issued + '</td><td>' + (rate || '') + '</td><td>' + esc(days) + '</td><td>' + (amount ? Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '0') + '</td><td>' + returned + '</td><td>' + balance + '</td><td>' + esc(line.unit || '—') + '</td><td>' + esc(line.remarks || line.remark || '') + '</td></tr>'; }).join('') || '<tr><td colspan="9">No item details</td></tr>') + '</tbody></table></div></td></tr>';
          return '<tr data-rental-issue tabindex="0" aria-expanded="false" style="cursor:pointer"><td>' + esc(fmtDate(issue.date)) + '</td><td class="no">' + esc(issue.no || '') + '</td><td>' + esc(lead.no) + '</td><td>' + esc(lead.customer) + '</td><td>' + esc(lead.branch) + '</td><td>' + totalReturned + ' / ' + totalIssued + '</td><td>' + esc(issue.issueBy || '—') + '</td></tr>' + detail;
        }).filter(Boolean);
      } else if (view === 'issueMaster' || view === 'returnMaster') {
        const issuing = view === 'issueMaster';
        const records = issuing ? rentalIssueRecords() : rentalReturnRecords();
        headers = issuing ? ['Issue Date', 'Issue No.', 'Lead No.', 'Customer', 'Branch', 'Issue Qty', 'Issue By', 'Actions'] : ['Return Date', 'Return No.', 'Lead No.', 'Customer', 'Branch', 'Return Qty', 'Actions'];
        rows = rentalFiltered(records, (x) => rentalLeadForNo(x.jobNo), (x) => x).map((record) => {
          const lead = rentalLeadForNo(record.jobNo); if (!lead) return '';
          let lines = parseLines(record.lines);
          if (!lines.length && record.items) lines = [{ item: record.items, qty: record.qty, unit: record.unit, remarks: record.remarks }];
          const totalQty = lines.reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
          const detail = '<tr class="rental-issue-detail" hidden><td colspan="' + headers.length + '"><div class="tbl-wrap"><table class="cards"><thead><tr><th>Rental Item</th><th>' + (issuing ? 'Issue Qty' : 'Return Qty') + '</th>' + (issuing ? '<th>Rate</th><th>No of Days</th><th>Amount</th>' : '') + '<th>Unit</th><th>Remarks</th></tr></thead><tbody>' + (lines.map((line) => { const qty = Number(line.qty) || 0; const rate = Number(line.rate) || 0; const days = line.days ?? ''; const amount = Number(line.amount) || Math.round(qty * rate * (Number(days) || 1) * 100) / 100; return '<tr><td>' + esc(line.item || '—') + '</td><td>' + esc(line.qty ?? '') + '</td>' + (issuing ? '<td>' + (rate || '') + '</td><td>' + esc(days) + '</td><td>' + (amount ? Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '0') + '</td>' : '') + '<td>' + esc(line.unit || '—') + '</td><td>' + esc(line.remarks || line.remark || '') + '</td></tr>'; }).join('') || '<tr><td colspan="' + (issuing ? '7' : '4') + '">No item details</td></tr>') + '</tbody></table></div></td></tr>';
          const firstCells = '<td class="nowrap-value">' + esc(fmtDate(record.date)) + '</td><td class="no">' + esc(record.no || '') + '</td><td>' + esc(lead.no) + '</td><td>' + esc(lead.customer) + '</td><td>' + esc(lead.branch) + '</td><td>' + totalQty + '</td>';
          const hasReturns = issuing && rentalIssueHasReturns(record);
          const actions = record.status === 'Cancelled' ? '<td>' + badge('Cancelled') + '</td>' : '<td class="acts"><span class="actbtns"><button class="ib" type="button" data-rental-record-act="edit" data-id="' + esc(record.id) + '" title="Edit" aria-label="Edit ' + esc(record.no || '') + '">' + IC.edit + '</button>' + (hasReturns ? '' : '<button class="ib ib-del" type="button" data-rental-record-act="cancel" data-id="' + esc(record.id) + '" title="Cancel" aria-label="Cancel ' + esc(record.no || '') + '">×</button>') + '</span></td>';
          return '<tr data-rental-master-row tabindex="0" aria-expanded="false" style="cursor:pointer">' + firstCells + (issuing ? '<td>' + esc(record.issueBy || '—') + '</td>' : '') + actions + '</tr>' + detail;
        }).filter(Boolean);
      } else if (view === 'pendingIssue') {
        headers = ['Lead No.', 'Date', 'Customer', 'Branch', 'Assigned To', 'Lead Description', 'Actions'];
        rows = rentalFiltered(rentalPendingIssueLeads(), (x) => x, (x) => x).map((lead) => '<tr><td class="no">' + esc(lead.no) + '</td><td>' + esc(fmtDate(lead.date)) + '</td><td>' + esc(lead.customer) + '</td><td>' + esc(lead.branch) + '</td><td>' + esc(lead.visitTo) + '</td><td>' + esc(lead.requirement) + '</td><td><button class="btn btn-sm btn-primary" data-rental-act="issue" data-id="' + esc(lead.id) + '">Issue Rental</button></td></tr>');
      } else if (view === 'pendingReturns') {
        headers = ['Lead No.', 'Customer', 'Branch', 'Issue Qty', 'Return Qty', 'Pending Return Qty', 'Actions'];
        rows = rentalFiltered(rentalPendingReturnLeadRows(), (x) => x.lead, (x) => x.lead).map((row) => '<tr><td class="no">' + esc(row.lead.no) + '</td><td>' + esc(row.lead.customer) + '</td><td>' + esc(row.lead.branch) + '</td><td>' + row.issued + '</td><td>' + row.returned + '</td><td><strong>' + row.balance + '</strong></td><td><button class="btn btn-sm" data-rental-act="return-all" data-id="' + esc(row.lead.id) + '">Return Rental</button></td></tr>');
      } else {
        headers = ['Lead No.', 'Customer', 'Branch', 'Rental', 'Taxable Amount (₹)', 'Actions'];
        rows = rentalFiltered(rentalPendingInvoiceRows(), (x) => x.lead, (x) => x.lead).map((row) => '<tr><td class="no">' + esc(row.lead.no) + '</td><td>' + esc(row.lead.customer) + '</td><td>' + esc(row.lead.branch) + '</td><td>' + row.lines.map((line) => esc(line.item) + ' × ' + line.qty).join('<br>') + '</td><td>' + row.amount.toFixed(2) + '</td><td><button class="btn btn-sm btn-primary" data-rental-act="invoice" data-id="' + esc(row.lead.id) + '">Create Invoice</button></td></tr>');
      }
      const term = (main.querySelector('#rental-custom-search').value || '').trim().toLowerCase();
      const filtered = rows.filter((html) => !term || html.replace(/<[^>]*>/g, ' ').toLowerCase().includes(term));
      page = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
      const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
      main.querySelector('#rental-custom-rows').innerHTML = filtered.length
        ? '<div class="tbl-wrap"><table class="cards"><thead><tr>' + headers.map((head) => '<th>' + esc(head) + '</th>').join('') + '</tr></thead><tbody>' + visible.join('') + '</tbody></table></div>' + paginationHtml(filtered.length, page, pageSize)
        : '<div class="empty"><h3>' + (rows.length ? 'No matches' : 'Nothing pending') + '</h3><p>' + (rows.length ? 'Try another search.' : 'New records will appear here when they reach this step.') + '</p></div>';
    };
    main.innerHTML = '<div class="page-head"><div><h1>' + esc(title) + '</h1></div></div><div class="card"><div class="toolbar"><input class="search" id="rental-custom-search" type="search" placeholder="Search ' + esc(title.toLowerCase()) + '…" aria-label="Search ' + esc(title) + '"></div><div id="rental-custom-rows"></div></div>';
    main.querySelector('#rental-custom-search').addEventListener('input', () => { page = 1; draw(); });
    main.querySelector('#rental-custom-rows').addEventListener('click', (event) => { const btn = event.target.closest('[data-page]'); if (btn) { page = Number(btn.dataset.page); draw(); } });
    const button = document.createElement('button'); button.type = 'button'; button.className = 'task-filter-toggle'; button.style.marginLeft = 'auto'; button.textContent = '⚙'; button.setAttribute('aria-label', 'Open filters'); button.setAttribute('aria-expanded', 'false'); main.querySelector('.toolbar').append(button);
    const backdrop = document.createElement('div'); backdrop.className = 'task-filter-backdrop'; backdrop.hidden = true;
    const panel = document.createElement('aside'); panel.className = 'task-filter-panel'; panel.hidden = true;
    const leads = all('leads').filter((x) => x.type === 'Rental');
    const options = (key) => [...new Set(leads.map((x) => x[key]).filter(Boolean))].sort().map((x) => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join('');
    panel.innerHTML = '<div class="task-filter-head"><h2>Filters</h2><button type="button" data-close aria-label="Close filters">×</button></div><div class="task-filter-body"><label>Customer<select data-filter="customer"><option value="">All customers</option>' + options('customer') + '</select></label><label>Source<select data-filter="source"><option value="">All sources</option>' + options('source') + '</select></label><label>Branch<select data-filter="branch"><option value="">All branches</option>' + options('branch') + '</select></label><label>Group by<select data-filter="group"><option value="">None</option><option value="date">Date</option><option value="branch">Branch</option><option value="customer">Customer</option><option value="status">Status</option></select></label><h3>Date range</h3><div class="task-filter-dates"><label>From<input type="date" data-filter="from"></label><label>To<input type="date" data-filter="to"></label></div></div><div class="task-filter-foot"><button type="button" class="btn" data-clear>Clear filters</button><button type="button" class="btn btn-primary" data-close>Done</button></div>';
    main.append(backdrop, panel);
    const open = (on) => { panel.hidden = !on; backdrop.hidden = !on; button.setAttribute('aria-expanded', String(on)); };
    button.addEventListener('click', () => open(true)); backdrop.addEventListener('click', () => open(false)); panel.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => open(false)));
    panel.addEventListener('change', () => { const v = (key) => panel.querySelector('[data-filter="' + key + '"]').value; rentalCustomer = v('customer'); rentalBranch = v('branch'); rentalSource = v('source'); rentalGroup = v('group'); rentalFrom = v('from'); rentalTo = v('to'); page = 1; draw(); });
    panel.querySelector('[data-clear]').addEventListener('click', () => { panel.querySelectorAll('[data-filter]').forEach((el) => { el.value = ''; }); rentalCustomer = rentalBranch = rentalSource = rentalGroup = rentalFrom = rentalTo = ''; page = 1; draw(); });
    main.addEventListener('click', (event) => {
      const issueRow = event.target.closest('tr[data-rental-issue], tr[data-rental-master-row]');
      if (issueRow && !event.target.closest('button,a,input,select,textarea')) {
        const detail = issueRow.nextElementSibling;
        if (detail?.classList.contains('rental-issue-detail')) { detail.hidden = !detail.hidden; issueRow.setAttribute('aria-expanded', String(!detail.hidden)); }
        return;
      }
      const recordAction = event.target.closest('[data-rental-record-act]');
      if (recordAction) {
        const record = all('challans').find((row) => row.id === recordAction.dataset.id); if (!record) return;
        if (recordAction.dataset.rentalRecordAct === 'edit') return openForm('challans', record.id, null, '', false, null, record.materialType === 'Return' ? 'Edit Rental Return' : 'Edit Rental Issue');
        if (recordAction.dataset.rentalRecordAct === 'cancel') {
          if (record.status === 'Cancelled') return;
          if (record.materialType !== 'Return' && rentalIssueHasReturns(record)) { toast('This issue cannot be cancelled because material has already been returned.'); return; }
          if (!window.confirm('Cancel rental issue or return ' + (record.no || '') + '?')) return;
          update('challans', record.id, { status: 'Cancelled', cancelDate: today(), cancelBy: ME?.name || ME?.username || '' });
          toast('Rental issue or return ' + (record.no || '') + ' cancelled'); draw(); return;
        }
      }
      const button = event.target.closest('[data-rental-act]'); if (!button) return;
      const lead = all('leads').find((row) => row.id === button.dataset.id); if (!lead) return;
      if (button.dataset.rentalAct === 'issue') return openForm('challans', null, { date: today(), jobNo: lead.no, customer: lead.customer, type: 'Rental', materialType: 'Issue', returnable: 'Yes', status: 'Dispatched', lines: '[]' }, '', false, null, 'Rental Issue');
      if (button.dataset.rentalAct === 'return-all') {
        const pending = rentalPendingReturnLeadRows().find((row) => row.lead.id === lead.id); if (!pending) return;
        return openForm('challans', null, { date: today(), jobNo: lead.no, customer: lead.customer, type: 'Rental', materialType: 'Return', returnable: 'No', status: 'Returned', lines: JSON.stringify(pending.lines) }, '', false, null, 'Rental Return');
      }
      if (button.dataset.rentalAct === 'return') {
        const line = { item: button.dataset.item, unit: button.dataset.unit || '', qty: button.dataset.qty, remarks: '' };
        return openForm('challans', null, { date: today(), jobNo: lead.no, customer: lead.customer, type: 'Rental', materialType: 'Return', returnable: 'No', status: 'Returned', lines: JSON.stringify([line]) }, '', false, null, 'Rental Return');
      }
      if (button.dataset.rentalAct === 'invoice') {
        const row = rentalPendingInvoiceRows().find((entry) => entry.lead.id === lead.id); if (!row) return;
        return openForm('invoices', null, { date: today(), source: 'Rental', jobNo: lead.no, customer: lead.customer, branch: lead.branch, materialInvoiceLines: JSON.stringify(row.lines), billAmount: row.amount.toFixed(2), gstRate: '18', status: 'Draft' }, '', false, null, 'Rental Invoice');
      }
    });
    draw();
  }

  function menuCount(item) {
    let count;
    if (item.rentalView) count = rentalCount(item.rentalView);
    else if (item.entity && !item.view && !item.autoNew) count = item.id === 'dispatch' && item.entity === 'counterSales' ? listRecords(item).reduce((n, order) => n + tradingDispatchEntries(order).length, 0) : listRecords(item).length;
    else if (item.view === 'commonJobs' && item.id !== 'dashboard') count = commonJobRows(item.id).length;
    else if (item.view === 'tradingInvoices') {
      count = item.invoiceMode === 'pending'
        ? new Set(tradingPendingInvoiceItems().map((row) => row.order.id)).size
        : all('invoices').filter((invoice) => invoice.source === 'Trading').length;
    }
    else if (item.id === 'pending-invoice') {
      const billed = new Set();
      all('invoices').forEach((invoice) => {
        if (invoice.status === 'Cancelled') return;
        let selected = [];
        try { selected = JSON.parse(invoice.selectedItems || '[]'); } catch (e) { /* older invoice */ }
        if (Array.isArray(selected)) selected.forEach((task) => billed.add((task.job?.no || invoice.jobNo || '') + '|' + task.task + '|' + (task.assigned || '')));
      });
      const materialByJob = pendingInvoiceMaterials();
      count = all('serviceJobs').filter((job) => parseSubs(job.subtasks).some((task) => subStatus(task) === 'Completed' && taskAmount(task) > 0 && !billed.has(job.no + '|' + task.task + '|' + (task.assigned || ''))) || [...(materialByJob.get(job.no)?.values() || [])].some((row) => pendingMaterialQty(row) > 0)).length;
    }
    else if (item.view === 'subtasks') count = all('serviceJobs').reduce((n, job) => n + parseSubs(job.subtasks).filter((t) => !item.taskStatus || subStatus(t) === item.taskStatus).length, 0);
    else if (item.view === 'rentalItems') count = all('rentalJobs').reduce((n, job) => n + listedJobItems('rentalJobs', job).length, 0);
    return count == null ? '' : `<span class="nav-count">${count}</span>`;
  }

  function renderModule(mod, viewId, q) {
    if (mod === 'amc' && viewId === 'inactive') {
      viewId = 'contracts';
      q.set('status', 'Inactive');
    }
    if (mod === 'service' && viewId === 'dashboard') viewId = 'leads';
    if (mod === 'trading' && viewId === 'sales') viewId = 'jobs';
    const m = M[mod]; const item = m.menu.find((x) => x.id === viewId) || m.menu[0];
    document.title = `${item.label} · ${m.name} — DG Set ERP`;
    app().innerHTML = `<div class="shell${sidebarHidden ? ' sidebar-hidden' : ''}" style="--ink:${m.ink};--tint:${m.tint}"><button id="module-menu-toggle" class="menu-btn float" type="button" aria-label="Show left menu" aria-controls="side" data-act="menu"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg></button>
      <aside class="side" id="side">
        <div class="side-head"><span class="side-ic" style="background:${m.color}">${svg(mod, 20)}</span><span class="side-title">${m.name}</span><button type="button" class="btn btn-sm sidebar-close" aria-label="Hide left menu" data-act="menu">×</button></div>
        <nav class="nav" aria-label="${m.name} menu">${m.menu.map((x) => `<a href="#/${mod}/${x.id}" class="${x.id === item.id ? 'on' : ''}"${x.id === item.id ? ' aria-current="page"' : ''}><span class="dot"></span>${esc(x.label)}${menuCount(x)}</a>`).join('')}</nav>
        <div class="side-foot"><a href="#/">← Home</a><a href="#/masters">Settings & Masters</a><button type="button" data-act="logout">Log out${ME ? ` (${esc(ME.name || ME.username)})` : ''}</button></div>
      </aside><div class="scrim" id="scrim" data-act="menu"></div>
      <main class="main" id="main"></main></div>`;
    syncSidebarButton();
    const main = $('#main');
    if (item.rentalView) return viewRentalCustom(main, item);
    if (item.view === 'commonJobs') return viewCommonJobs(main, item);
    if (item.view === 'dashboard') main.innerHTML = viewDashboard(mod);
    else if (item.view === 'reports') main.innerHTML = viewReports(mod, item);
    else if (item.view === 'masters') main.innerHTML = viewMasters();
    else if (item.view === 'orgSettings') viewOrgSettings(main);
    else if (item.view === 'subtasks') viewSubtasks(main, q, item);
    else if (item.view === 'tradingItems' || item.view === 'rentalItems') viewJobItems(main, m.main);
    else if (item.view === 'materialInvoices') viewMaterialInvoices(main);
    else if (item.view === 'tradingInvoices') viewTradingInvoices(main, item.invoiceMode);
    else if (item.view === 'amcCalendar') viewAmcCalendar(main);
    else viewList(main, mod, item, q);
    if (item.autoNew || q.get('new') === '1') setTimeout(() => openForm(item.entity, null, { ...(item.filterDefaults || defaultsFrom(item.filter)) }), 30);
    if (q.get('id')) setTimeout(() => openForm(item.entity, q.get('id')), 30);
  }
  const defaultsFrom = (filter) => { const d = {}; Object.entries(filter || {}).forEach(([k, v]) => { if (!Array.isArray(v)) d[k] = v; }); return d; };

  function matches(r, filter) { return Object.entries(filter || {}).every(([k, v]) => Array.isArray(v) ? v.includes(r[k]) : r[k] === v); }

  function viewDashboard(mod) {
    const m = M[mod]; const ent = m.main; const cfg = E[ent]; const recs = all(ent);
    const statuses = (fieldOf(ent, 'status') || {}).o || [];
    const listItem = m.menu.find((x) => x.entity === ent && !x.filter && !x.autoNew) || {};
    const listId = listItem.id;
    const kpis = [`<a class="kpi" href="#/${mod}/${listId}"><span class="kpi-n">${recs.length}</span><span class="kpi-l">All ${esc(plural(cfg.one))}</span></a>`]
      .concat(statuses.map((s) => `<a class="kpi" href="#/${mod}/${listId}?status=${encodeURIComponent(s)}"><span class="kpi-n">${recs.filter((r) => r.status === s).length}</span><span class="kpi-l">${esc(s)}</span></a>`));
    if (mod === 'rental') ['Available', 'On Rent', 'Under Maintenance'].forEach((s) => kpis.push(`<a class="kpi" href="#/rental/fleet?status=${encodeURIComponent(s)}"><span class="kpi-n">${all('fleet').filter((r) => r.status === s).length}</span><span class="kpi-l">Fleet · ${s}</span></a>`));
    if (mod === 'trading') kpis.push(`<a class="kpi" href="#/trading/stock"><span class="kpi-n">${all('items').filter((r) => +r.stock <= +r.reorder).length}</span><span class="kpi-l">Low-stock items</span></a>`);
    if (mod === 'amc') kpis.push(`<a class="kpi" href="#/amc/due"><span class="kpi-n">${all('pmVisits').filter((r) => r.status === 'Due' || r.status === 'Overdue').length}</span><span class="kpi-l">PM visits due</span></a>`);
    const recent = recs.slice(0, 6);
    if (mod === 'service') {
      const newLabel = listItem.newLabel || cfg.one;
      const workflow = (m.flow || []).map((step, index) => `<div class="sd-step"><span class="sd-step-number">${index + 1}</span><span>${esc(step)}</span></div>`).join('');
      const activity = recent.slice(0, 3).map((job) => `<li class="sd-activity-item"><span class="sd-activity-dot"></span><div><strong>${esc(job.no || 'Job')}</strong><span>${esc(job.customer || 'Customer')} · ${esc(job.site || 'Location')}</span><small>Job entry · ${esc(fmtDate(job.date) || 'Date unavailable')}</small></div></li>`).join('');
      const recentRows = recent.map((job) => {
        const tasks = parseSubs(job.subtasks);
        const completed = tasks.filter((task) => subStatus(task) === 'Completed').length;
        return `<tr><td class="no">${esc(job.no || '—')}</td><td>${esc(job.customer || '—')}</td><td>${esc(job.site || '—')}</td><td><span class="sd-task-count">${completed}/${tasks.length}</span></td><td>${badge(job.status || 'Open')}</td>${actionsCell('serviceJobs', job.id, job.no || 'Job', { noDel: true })}</tr>`;
      }).join('');
      return `<div class="service-dashboard">
        <section class="sd-hero"><div class="sd-hero-copy"><span class="sd-eyebrow">SERVICE OPERATIONS</span><h1>Service Dashboard</h1><p>End-to-end service operations for your DG sets.</p><button class="btn sd-new-job" type="button" data-act="new" data-ent="${ent}" data-title="${esc(newLabel)}">+ New Job</button></div><div class="sd-hero-mark" aria-hidden="true"><span>DG</span><i></i></div></section>
        <div class="kpis service-kpis">${kpis.join('')}</div>
        <div class="sd-overview">
          <section class="card sd-workflow"><div class="card-h"><div><h2>Service Workflow</h2><p>From lead to invoice</p></div></div><div class="sd-steps">${workflow}</div></section>
          <section class="card sd-activity"><div class="card-h"><div><h2>Recent Activity</h2><p>Latest job updates</p></div></div><ul>${activity || '<li class="sd-no-activity">No recent jobs yet.</li>'}</ul></section>
        </div>
        <section class="card sd-recent"><div class="card-h"><div><h2>Recent Jobs</h2><p>Track service progress at a glance</p></div><a href="#/${mod}/${listId}" class="btn btn-sm">View all jobs</a></div>
          ${recent.length ? `<div class="tbl-wrap"><table class="sd-table"><thead><tr><th>Job No.</th><th>Customer</th><th>Location</th><th>Tasks Done</th><th>Status</th><th class="acts">Actions</th></tr></thead><tbody>${recentRows}</tbody></table></div>` : '<div class="empty"><h3>No jobs yet</h3><p>Create the first job using New Job.</p></div>'}
        </section>
      </div>`;
    }
    return `<div class="page-head"><div><h1>${m.name} Dashboard</h1><p class="sub">Live counts from your ${esc(plural(cfg.one.toLowerCase()))}. Tap a number to open the list.</p></div>
      <button class="btn btn-dark" type="button" data-act="new" data-ent="${ent}" data-title="${esc(listItem.newLabel || cfg.one)}">${(listItem.newLabel || cfg.one).startsWith("New ") ? esc(listItem.newLabel || cfg.one) : "New " + esc(listItem.newLabel || cfg.one)}</button></div>
      <div class="kpis">${kpis.join('')}</div>
      ${m.flow ? `<div class="card" style="margin-bottom:20px"><div class="card-h"><h2>How ${m.name.toLowerCase()} works</h2></div><div class="flow">${m.flow.map((s, i) => `${i ? '<span class="arr" aria-hidden="true">→</span>' : ''}<span class="step">${esc(s)}</span>`).join('')}</div></div>` : ''}
      <div class="card"><div class="card-h"><h2>Recent ${esc(plural(cfg.one.toLowerCase()))}</h2><a href="#/${mod}/${listId}" class="btn btn-sm">View all</a></div>
      ${recent.length ? table(ent, cfg.cols, recent) : emptyState(ent)}</div>`;
  }

  function viewReports(mod, item) {
    const rows = item.ents.map((spec) => {
      const [ent, src] = spec.split(':'); const filt = src ? (ent === 'invoices' ? { source: src } : { type: src }) : null;
      const recs = all(ent).filter((r) => matches(r, filt)); const sts = (fieldOf(ent, 'status') || {}).o || [];
      const money = ['taxable', 'amount', 'rent', 'value'].find((k) => fieldOf(ent, k));
      const total = money ? recs.reduce((a, r) => a + (+r[money] || 0), 0) : null;
      return `<tr data-ent="${ent}"><td><b>${esc(E[ent].one)}s${src ? ' · ' + esc(src) : ''}</b></td><td>${recs.length}</td><td>${sts.map((s) => `${esc(s)}: <b>${recs.filter((r) => r.status === s).length}</b>`).join(' · ') || '—'}</td><td>${total != null ? inr(total) : '—'}</td><td><button class="btn btn-sm" type="button" data-act="csv" data-ent="${ent}" data-src="${esc(src || '')}">Export CSV</button></td></tr>`;
    });
    return `<div class="page-head"><div><h1>${M[mod].name} Reports</h1><p class="sub">Summary of every register in this module. Export any register to Excel as CSV.</p></div></div>
      <div class="card"><div class="tbl-wrap"><table class="cards rep"><thead><tr><th>Register</th><th>Records</th><th>By status</th><th>Value</th><th></th></tr></thead><tbody>${rows.join('')}</tbody></table></div></div>`;
  }

  const SUB_ST = ['Pending', 'Completed'];
  const normaliseTaskDate = (value) => { const raw = String(value || '').trim(); if (/^\d{2}-\d{2}-\d{4}$/.test(raw)) { const [dd, mm, yyyy] = raw.split('-'); return `${yyyy}-${mm}-${dd}`; } return raw; };
  const parseSubs = (v) => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.map((t) => ({ ...t, assigned: normaliseTaskDate(t.assigned), completed: normaliseTaskDate(t.completed) })) : []; } catch (e) { return []; }; };
  const taskQty = (t) => t.qty === '' || t.qty == null ? 1 : Number(t.qty) || 0;
  const taskAmount = (t) => Math.round(taskQty(t) * (Number(t.rate) || 0) * 100) / 100;
  function billedTask(jobNo, task) {
    if (!jobNo || !task || subStatus(task) !== 'Completed') return false;
    return all('invoices').some((invoice) => {
      if (invoice.status === 'Cancelled') return false;
      if (invoice.jobNo !== jobNo && !String(invoice.jobNo || '').startsWith(jobNo + ' ')) return false;
      let selected = []; try { selected = JSON.parse(invoice.selectedItems || '[]'); } catch (e) { return false; }
      return Array.isArray(selected) && selected.some((line) => line.task === task.task && (line.assigned || '') === (task.assigned || '') && (line.assignee || '') === (task.assignee || ''));
    });
  }
  const subStatus = (t) => (t.completed || t.status === 'Done') ? 'Completed' : 'Pending';
  // generic item table (used by Delivery Challan)
  const parseLines = (v) => { if (Array.isArray(v)) return v; try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  function orderDispatchItems(order) {
    const saved = parseLines(order?.dispatchItems);
    if (saved.length) return saved;
    const ordered = parseLines(order?.items);
    const recovered = new Map();
    all('challans').filter((challan) => challan.type === 'Trading' && challan.jobNo === order?.no).forEach((challan) => {
      const lines = parseLines(challan.lines);
      (lines.length ? lines : [{ item: challan.items, qty: challan.qty, unit: challan.unit }]).forEach((line) => {
        const lineIndex = ordered.findIndex((item) => item.item === line.item && (item.unit || '') === (line.unit || ''));
        if (lineIndex < 0) return;
        const old = recovered.get(lineIndex) || { ...ordered[lineIndex], lineIndex, dispatchQty: 0, remark: '' };
        old.dispatchQty += Number(line.qty) || 0;
        old.remark = old.remark || line.remarks || line.remark || '';
        recovered.set(lineIndex, old);
      });
    });
    return [...recovered.values()];
  }
  function orderDispatchHistory(order) {
    const saved = parseLines(order?.dispatchHistory);
    if (saved.length) return saved;
    const ordered = parseLines(order?.items);
    return all('challans').filter((challan) => challan.type === 'Trading' && challan.jobNo === order?.no).map((challan) => ({
      date: challan.date, dispatchBy: challan.dispatchBy || '', challanNo: challan.no || '',
      items: parseLines(challan.lines).map((line) => {
        const lineIndex = ordered.findIndex((item) => item.item === line.item && (item.unit || '') === (line.unit || ''));
        return { ...line, lineIndex, dispatchQty: Number(line.qty) || 0, remark: line.remarks || line.remark || '' };
      }).filter((line) => line.dispatchQty > 0 && line.lineIndex >= 0),
    })).filter((entry) => entry.items.length);
  }
  function orderDispatchQty(order, index, line) {
    const saved = orderDispatchItems(order);
    const entry = saved.find((item) => Number.isInteger(item.lineIndex) && item.lineIndex === index)
      || (saved[index]?.item === line.item ? saved[index] : null)
      || saved.find((item) => item.item === line.item && (item.unit || '') === (line.unit || ''));
    return Math.max(0, Number(entry?.dispatchQty) || 0);
  }
  function pendingDispatchLines(order) {
    return parseLines(order?.items).map((line, index) => {
      const dispatchedQty = orderDispatchQty(order, index, line);
      const orderedQty = Number(line.qty) || 0;
      return { ...line, lineIndex: index, orderedQty, dispatchedQty, remainingQty: Math.max(0, orderedQty - dispatchedQty) };
    }).filter((line) => line.remainingQty > 0);
  }
  function orderHasPendingDispatch(order) {
    const dispatchItems = orderDispatchItems(order);
    if (order?.status === 'Dispatched' && dispatchItems.length === 0) return false;
    return parseLines(order?.items).some((line, index) => Math.max(0, (Number(line.qty) || 0) - orderDispatchQty(order, index, line)) > 0);
  }
  const gridCols = (f) => f.cols.map((c) => `minmax(0,${c.w || 1}fr)`).join(' ') + (f.orderItems ? ' 72px' : ' 46px');
  function challansFor(jobNo) { return all('challans').filter((c) => c.jobNo && (c.jobNo === jobNo || c.jobNo.startsWith(jobNo + ' '))); }
  function challanTable(dcs) {
    return dcs.length ? `<table class="infotbl"><thead><tr><th>Type</th><th>Challan No</th><th>Date</th><th>Items</th><th>Dispatch Through</th><th>CN No.</th></tr></thead><tbody>${dcs.map((c) => `<tr><td>${esc(c.materialType || 'Issue')}</td><td>${esc(c.no)}</td><td>${esc(fmtDate(c.date))}</td><td>${parseLines(c.lines).map((x) => esc(`${x.item || ''}${x.qty ? ' × ' + x.qty + (x.unit ? ' ' + x.unit : '') : ''}`)).join('<br>') || esc(c.items || '')}</td><td>${esc(c.dispatch || '')}</td><td>${esc(c.cnNo || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="hint">No material issues or returns for this job yet.</p>';
  }
  function jobInfoHtml(jobVal, ent, editable = false) {
    const job = byNoPrefix(ent, jobVal);
    if (!job) return '<p class="hint" style="margin:0">Select a Job No. to see its job items and delivery challans.</p>';
    if (ent !== 'serviceJobs') {
      const rows = listedJobItems(ent, job).map((part) => [esc(part)]);
      return `<h3 class="infoh">Job Items — ${esc(job.no)}</h3>${detailTable(['Particular'], rows, 'No job items on this job.')}
        <h3 class="infoh">Material</h3>${challanTable(challansFor(job.no))}`;
    }
    const selected = parseSubs(cur?.selectedItems || '[]');
    let taskFormSavedMaterialLines = [];
    try { taskFormSavedMaterialLines = JSON.parse(cur?.materialInvoiceLines || '[]'); } catch (e) { taskFormSavedMaterialLines = []; }
    let taskFormChosenMaterials = [];
    try { taskFormChosenMaterials = JSON.parse(cur?.selectedMaterials || '[]'); } catch (e) { taskFormChosenMaterials = []; }
    const hasSavedMaterials = (Array.isArray(taskFormSavedMaterialLines) && taskFormSavedMaterialLines.length > 0)
      || (Array.isArray(taskFormChosenMaterials) && taskFormChosenMaterials.length > 0)
      || cur?.source === 'Material';
    const hasSelectedTaskList = cur?.selectedItems != null && cur.selectedItems !== '';
    const items = hasSelectedTaskList || hasSavedMaterials ? selected : parseSubs(job.subtasks);
    const dcs = all('challans').filter((c) => c.jobNo && (c.jobNo === job.no || c.jobNo.startsWith(job.no + ' ')));
    const t1 = items.length ? `<table class="infotbl invoice-item-table"><thead><tr><th>Particular</th><th>Assigned Date</th><th>Assignee</th><th>Complete Date</th><th>Qty</th><th>Rate</th><th>Amount</th><th>GST %</th><th>GST Amount</th><th>Line Total</th></tr></thead><tbody>${items.map((t, i) => { const itemRate = Number(t.gstRate ?? cur?.gstRate ?? 18); const itemAmount = taskAmount(t); const itemGst = Math.round(itemAmount * itemRate) / 100; return `<tr data-invoice-task="${i}"><td>${esc(t.task)}</td><td>${esc(fmtDate(t.assigned))}</td><td>${esc(t.assignee || '')}</td><td>${esc(fmtDate(t.completed))}</td><td>${editable && selected.length ? `<input class="invoice-task-qty" type="number" min="0" step="any" value="${esc(taskQty(t))}" aria-label="Task Qty">` : esc(taskQty(t))}</td><td>${editable && selected.length ? `<input class="invoice-task-rate" type="number" min="0" step="any" value="${esc(t.rate ?? '')}" aria-label="Task Rate">` : esc(t.rate ?? '—')}</td><td class="invoice-task-amount">${esc(itemAmount.toFixed(2))}</td><td>${editable && selected.length ? `<select class="invoice-task-gst" aria-label="Task GST percentage">${O.gst.map((rate) => `<option value="${rate}"${Number(rate) === itemRate ? ' selected' : ''}>${rate}%</option>`).join('')}</select>` : esc(itemRate + '%')}</td><td class="invoice-task-gst-amount">${itemGst.toFixed(2)}</td><td class="invoice-task-total">${(itemAmount + itemGst).toFixed(2)}</td></tr>`; }).join('')}</tbody></table>` : '<p class="hint">No selected tasks.</p>';
    const materialTotals = new Map();
    dcs.forEach((c) => {
      const issue = c.materialType !== 'Return';
      const lines = parseLines(c.lines);
      (lines.length ? lines : [{ item: c.items || '—', qty: 0, unit: '' }]).forEach((x) => {
        const key = (x.item || '—') + '|' + (x.unit || '');
        const row = materialTotals.get(key) || { item: x.item || '—', unit: x.unit || '', issue: 0, returned: 0 };
        const qty = Number(x.qty) || 0;
        if (issue) row.issue += qty; else row.returned += qty;
        materialTotals.set(key, row);
      });
    });
    let challanItems = [...materialTotals.values()];
    const savedMaterialLines = (() => { try { return JSON.parse(cur?.materialInvoiceLines || '[]'); } catch (e) { return []; } })();
    const selectedMaterialKeys = new Set(savedMaterialLines.map((x) => (x.item || '') + '|' + (x.unit || '')));
    let chosenMaterial = [];
    try { chosenMaterial = JSON.parse(cur?.selectedMaterials || '[]'); } catch (e) { /* older invoice */ }
    if (!Array.isArray(chosenMaterial)) chosenMaterial = [];
    const chosenKeys = new Set(chosenMaterial.map((row) => (row.item || '') + '|' + (row.unit || '')));
    if (selectedMaterialKeys.size || chosenKeys.size || cur?.pendingMaterialInvoice || cur?.pendingTaskInvoice) challanItems = challanItems.filter((row) => selectedMaterialKeys.has((row.item || '') + '|' + (row.unit || '')) || chosenKeys.has((row.item || '') + '|' + (row.unit || '')));
    const showMaterialBalance = !!(cur?.pendingMaterialInvoice || cur?.pendingTaskInvoice);
    const editableMaterial = !cur?.invoiceReadOnly && (editable || showMaterialBalance);
    const savedLineFor = (row) => savedMaterialLines.find((x) => x.item === row.item && (x.unit || '') === (row.unit || '')) || savedMaterialLines.find((x) => x.item === row.item) || {};
    const t2 = challanItems.length ? `<table class="infotbl invoice-item-table"><thead><tr>${showMaterialBalance ? '<th>Item</th><th>Unit</th><th>Qty</th><th>Issue</th><th>Return</th><th>Balance</th><th>Invoice Qty</th><th>Rate</th><th>Amount</th><th>GST %</th><th>GST Amount</th><th>Line Total</th>' : '<th>Item</th><th>Unit</th><th>Invoice Qty</th><th>Rate</th><th>Amount</th><th>GST %</th><th>GST Amount</th><th>Line Total</th>'}</tr></thead><tbody>${challanItems.map((row) => {
      const line = savedLineFor(row);
      const itemAmount = Number(line.amount) || (Number(line.qty) || 0) * (Number(line.rate) || 0);
      const itemRate = Number(line.gstRate ?? cur?.gstRate ?? 18);
      const itemGst = Math.round(itemAmount * itemRate) / 100;
      return `<tr><td>${esc(row.item)}</td><td>${esc(row.unit || '—')}</td>${showMaterialBalance ? `<td>${esc(String(row.issue))}</td><td>${esc(String(row.issue))}</td><td>${esc(String(row.returned))}</td><td>${esc(String(row.issue - row.returned))}</td>` : ''}<td>${editableMaterial ? `<input class="material-invoice-qty" type="number" min="0" step="any" data-item="${esc(row.item)}" data-unit="${esc(row.unit)}" value="${esc(line.qty ?? '')}">` : esc(line.qty === '' || line.qty == null ? '—' : line.qty)}</td><td>${editableMaterial ? `<input class="material-invoice-rate" type="number" min="0" step="any" data-item="${esc(row.item)}" data-unit="${esc(row.unit)}" value="${esc(line.rate ?? '')}">` : esc(line.rate === '' || line.rate == null ? '—' : line.rate)}</td><td><span class="material-invoice-amount" data-item="${esc(row.item)}" data-unit="${esc(row.unit)}">${esc(line.amount ?? '0')}</span></td><td>${editableMaterial ? `<select class="material-invoice-gst" aria-label="Material GST percentage">${O.gst.map((rate) => `<option value="${rate}"${Number(rate) === itemRate ? ' selected' : ''}>${rate}%</option>`).join('')}</select>` : esc(itemRate + '%')}</td><td class="material-invoice-gst-amount">${itemGst.toFixed(2)}</td><td class="material-invoice-total">${(itemAmount + itemGst).toFixed(2)}</td></tr>`;
    }).join('')}</tbody></table>` : '<p class="hint">No delivery challans for this job.</p>';
    return `<h3 class="infoh">Tasks — ${esc(job.no)}</h3>${t1}<h3 class="infoh">Material</h3>${t2}`;
  }
  function itemOptions(v, entity = 'items') {
    const cfg = E[entity] || E.items; const opts = all(entity).map((r) => cfg.label(r)); if (v && !opts.includes(v)) opts.unshift(v);
    return `<option value="">${opts.length ? 'Select item' : `No ${entity === 'rentalItems' ? 'rental items' : 'items'} yet — tap + to add`}</option>${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}`;
  }
  function lineRow(f, r, showAdd = false) {
    return `<div class="subrow" style="grid-template-columns:${gridCols(f)}">${f.cols.map((c) => {
      const v = r[c.k] ?? (c.k === 'days' ? '1' : ''); const a = `class="l-${c.k}" aria-label="${esc(c.l)}"`;
      if (c.t === 'select') return `<select ${a}${f.autoUnit && c.k === 'unit' ? ' disabled' : ''}><option value=""></option>${c.o.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      if (c.t === 'number') { const min = c.minFor ? Number(c.minFor(r)) : Number(c.min) || 0; return `<input ${a} type="number" step="any" inputmode="decimal" value="${esc(v)}"${min > 0 ? ` min="${min}"` : ''}>`; }
      if (c.t === 'computed') return `<output ${a} data-line-amount>${esc(inr(v) || '—')}</output>`;
      if (c.t === 'display') return `<output ${a} data-value="${esc(v)}" readonly>${esc(c.format === 'money' && v !== '' ? Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v || '—')}</output>`;
      if (c.t === 'itemref') return `<div class="l-itemcell"><select ${a}>${itemOptions(v, f.itemEntity || 'items')}</select>${f.noItemAdd ? '' : `<button type="button" class="plus" data-itemadd="1" data-item-entity="${esc(f.itemEntity || 'items')}" aria-label="Add new item" title="Add new item"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>`}</div>`;
      return `<textarea ${a} rows="1">${esc(v)}</textarea>`;
    }).join('')}<div class="order-line-actions"><button type="button" class="x" data-line="del" aria-label="Remove item"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>${showAdd ? '<button type="button" class="order-add-item" data-line="add" data-field="items" aria-label="Add item" title="Add item"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' : ''}</div></div>`;
  }
  function refreshOrderTotals(root) {
    const box = root.querySelector('#f_items'); if (!box) return;
    let total = 0;
    box.querySelectorAll('.subrow').forEach((row) => {
      const qty = Number(row.querySelector('.l-qty')?.value) || 0;
      const rate = Number(row.querySelector('.l-rate')?.value) || 0;
      const amount = qty * rate; total += amount;
      const output = row.querySelector('[data-line-amount]'); if (output) output.textContent = amount ? inr(amount) : '—';
    });
    const totalEl = root.querySelector('#f_items_total'); if (totalEl) totalEl.textContent = inr(total) || '₹ 0.00';
  }
  function refreshRentalIssueAmounts(root) {
    root.querySelectorAll('#f_lines .subrow').forEach((row) => {
      const qty = Number(row.querySelector('.l-qty')?.value) || 0;
      const rate = Number(row.querySelector('.l-rate')?.value) || 0;
      const days = Number(row.querySelector('.l-days')?.value) || 0;
      const amount = Math.round(qty * rate * days * 100) / 100;
      const output = row.querySelector('[data-line-amount]'); if (output) output.textContent = amount ? Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '0';
    });
  }
  const MAX_PHOTOS = 5;
  function photoThumbs(list) {
    return list.map((src, i) => `<span class="thumb"><button type="button" class="tview" data-photo="${i}" aria-label="View photo ${i + 1}"><img src="${esc(src)}" alt=""></button><button type="button" class="tdel" data-photodel="${i}" aria-label="Remove photo ${i + 1}">×</button></span>`).join('');
  }
  function billedPhotoThumbs(list) { return (list || []).map((src, i) => `<span class="thumb"><button type="button" class="tview" data-photo="${i}" aria-label="View photo ${i + 1}"><img src="${esc(src)}" alt=""></button></span>`).join(''); }
  // shrink a photo before storing it (long side 1000px, JPEG)
  function shrinkPhoto(file) {
    return new Promise((res) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, 1000 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.6)); };
      img.onerror = () => { URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }
  function setRowPhotos(cell, list) {
    cell.querySelector('.s-photos').value = JSON.stringify(list);
    cell.querySelector('.thumbs').innerHTML = photoThumbs(list);
    cell.querySelector('.addphoto').hidden = list.length >= MAX_PHOTOS;
  }
  function viewPhoto(src) {
    const v = document.createElement('div'); v.className = 'overlay qa photoview'; v.innerHTML = `<div class="pv"><img src="${esc(src)}" alt="Job item photo"><button type="button" class="x" aria-label="Close photo">×</button></div>`;
    document.body.appendChild(v); const close = () => v.remove();
    v.addEventListener('click', (e) => { if (e.target === v || e.target.closest('.x')) close(); });
    v.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }); v.querySelector('.x').focus();
  }
  function jobItemPhotoEditor(photos) {
    return `<div class="s-photo-cell col-photos"><input type="hidden" class="s-photos" value="${esc(JSON.stringify(photos))}"><div class="thumbs">${photoThumbs(photos)}</div>
        <label class="addphoto"${photos.length >= MAX_PHOTOS ? ' hidden' : ''}><input type="file" class="s-file" accept="image/*" multiple><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg><span>Add</span></label></div>`;
  }

  function subRow(t) {
    const eng = refOptions({ ref: 'users' }); if (t.assignee && !eng.includes(t.assignee)) eng.push(t.assignee);
    const locked = billedTask(cur?.no, t); const disabled = locked ? ' disabled title="Already invoiced"' : '';
    return `<div class="subrow${locked ? ' task-billed' : ''}">
      <textarea class="s-task" rows="1" placeholder="Particular, e.g. Replace AVR" aria-label="Particular"${disabled}>${esc(t.task || '')}</textarea>
      <input class="s-assigned" type="date" value="${esc(t.assigned || today())}" aria-label="Assigned date"${disabled}>
      <select class="s-who" aria-label="Assignee"${disabled}><option value="">${eng.length ? 'Assignee' : 'Add users in Masters'}</option>${eng.map((o) => `<option${o === t.assignee ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>
      <input class="s-done col-complete" type="date" value="${esc(t.completed || '')}" aria-label="Complete date"${disabled}>
      <input class="s-rate col-rate" type="number" step="any" min="0" value="${esc(t.rate ?? '')}" placeholder="Rate" aria-label="Rate"${disabled}>
      <input class="s-qty col-qty" type="number" step="any" min="0" value="${esc(taskQty(t))}" aria-label="Qty"${disabled}>
      <output class="s-amount col-amount" aria-label="Amount">${esc(taskAmount(t).toFixed(2))}</output>
      <textarea class="s-rem col-remarks" rows="1" placeholder="Remarks" aria-label="Remarks"${disabled}>${esc(t.remarks || '')}</textarea>
      ${locked ? `<div class="s-photo-cell col-photos"><input type="hidden" class="s-photos" value="${esc(JSON.stringify(t.photos || []))}"><div class="thumbs">${billedPhotoThumbs(t.photos || [])}</div></div>` : jobItemPhotoEditor(t.photos || [])}
      <button type="button" class="x" data-sub="del"${disabled} aria-label="Remove job item"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>`;
  }
  function paginationHtml(total, page, pageSize = 20) {
    const pages = Math.ceil(total / pageSize);
    if (pages <= 1) return '';
    return `<nav class="pagination" aria-label="Table pages"><span>Page ${page} of ${pages}</span><div><button class="btn" type="button" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>Previous</button><button class="btn" type="button" data-page="${page + 1}"${page >= pages ? ' disabled' : ''}>Next</button></div></nav>`;
  }

  function tradingPendingInvoiceItems() {
    const invoices = all('invoices').filter((invoice) => invoice.source === 'Trading' && invoice.status !== 'Cancelled');
    const invoiced = new Map(); const legacyOrders = new Set();
    const indexFor = (order, line) => Number.isInteger(Number(line?.lineIndex))
      ? Number(line.lineIndex)
      : parseLines(order?.items).findIndex((ordered) => ordered.item === line?.item && (ordered.unit || '') === (line?.unit || ''));
    invoices.forEach((invoice) => {
      const order = all('counterSales').find((entry) => entry.no === invoice.jobNo || String(invoice.jobNo || '').startsWith(entry.no + ' '));
      if (!order) return;
      const lines = parseLines(invoice.materialInvoiceLines);
      if (!lines.length) { legacyOrders.add(order.id); return; }
      lines.forEach((line) => {
        const index = indexFor(order, line); if (index < 0) return;
        const key = order.id + '|' + index;
        invoiced.set(key, (invoiced.get(key) || 0) + (Number(line.qty) || 0));
      });
    });
    const rows = [];
    all('counterSales').forEach((order) => {
      const orderedLines = parseLines(order.items);
      const dispatched = new Map();
      orderDispatchHistory(order).forEach((entry) => parseLines(entry.items).forEach((line) => {
        const index = indexFor(order, line); if (index < 0) return;
        const key = order.id + '|' + index;
        const record = dispatched.get(key) || { qty: 0, lastDate: '', dispatchBy: '' };
        record.qty += Number(line.dispatchQty ?? line.qty) || 0;
        record.lastDate = entry.date || record.lastDate;
        record.dispatchBy = entry.dispatchBy || record.dispatchBy;
        dispatched.set(key, record);
      }));
      dispatched.forEach((dispatch, key) => {
        const index = Number(key.split('|').at(-1)); const line = orderedLines[index] || {};
        const invoicedQty = legacyOrders.has(order.id) ? dispatch.qty : (invoiced.get(key) || 0);
        const pendingQty = Math.max(0, dispatch.qty - invoicedQty);
        if (!pendingQty) return;
        rows.push({ order, index, leadNo: String(order.leadNo || '').split(' — ')[0], item: line.item || '—', unit: line.unit || '', dispatchQty: dispatch.qty, invoicedQty, pendingQty, rate: Number(line.rate) || 0, lastDate: dispatch.lastDate, dispatchBy: dispatch.dispatchBy });
      });
    });
    return rows;
  }

  function openTradingInvoiceEditor(invoice) {
    const order = all('counterSales').find((entry) => entry.no === invoice.jobNo || String(invoice.jobNo || '').startsWith(entry.no + ' '));
    if (!order) { toast('Related order could not be found'); return; }
    const existing = parseLines(invoice.materialInvoiceLines); const orderLines = parseLines(order.items);
    const otherInvoices = all('invoices').filter((record) => record.source === 'Trading' && record.id !== invoice.id && record.status !== 'Cancelled' && (record.jobNo === invoice.jobNo || String(invoice.jobNo || '').startsWith(String(record.jobNo || '') + ' ')));
    const dispatches = orderDispatchHistory(order).flatMap((entry) => parseLines(entry.items));
    const rows = orderLines.map((ordered, index) => {
      const lineIndexFor = (line) => line.lineIndex != null && line.lineIndex !== '' && Number.isInteger(Number(line.lineIndex)) ? Number(line.lineIndex) : orderLines.findIndex((item) => item.item === line.item && (item.unit || '') === (line.unit || ''));
      const dispatchedQty = dispatches.reduce((sum, line) => sum + (lineIndexFor(line) === index ? Number(line.dispatchQty ?? line.qty) || 0 : 0), 0);
      const otherQty = otherInvoices.reduce((sum, record) => sum + parseLines(record.materialInvoiceLines).reduce((n, line) => n + (lineIndexFor(line) === index ? Number(line.qty) || 0 : 0), 0), 0);
      const saved = existing.find((line) => (line.lineIndex != null && line.lineIndex !== '' && Number(line.lineIndex) === index) || (line.item === ordered.item && (line.unit || '') === (ordered.unit || ''))) || {};
      return { index, item: ordered.item || '', unit: ordered.unit || '', dispatchedQty, maxQty: Math.max(0, dispatchedQty - otherQty), qty: Number(saved.qty) || 0, rate: Number(saved.rate ?? ordered.rate) || 0, gstRate: Number(saved.gstRate ?? invoice.gstRate ?? 18) };
    }).filter((line) => line.dispatchedQty > 0);
    const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay';
    const rowsHtml = rows.map((line) => '<tr data-index="' + line.index + '" data-max="' + line.maxQty + '"><td>' + esc(line.item) + '</td><td>' + esc(line.unit || '—') + '</td><td>' + line.dispatchedQty + '</td><td><input type="number" min="0" max="' + line.maxQty + '" step="any" class="edit-inv-qty" value="' + line.qty + '"></td><td><input type="number" min="0" step="any" class="edit-inv-rate" value="' + line.rate + '"></td><td class="edit-inv-amount">' + invoiceNumber(line.qty * line.rate) + '</td><td><select class="edit-inv-gst native-select" aria-label="GST percentage for ' + esc(line.item) + '">' + O.gst.map((value) => '<option value="' + esc(value) + '"' + (Number(value) === line.gstRate ? ' selected' : '') + '>' + esc(value) + '%</option>').join('') + '</select></td><td class="edit-inv-gst-amount">' + invoiceNumber(Math.round(line.qty * line.rate * line.gstRate) / 100) + '</td><td class="edit-inv-total">' + invoiceNumber(line.qty * line.rate + Math.round(line.qty * line.rate * line.gstRate) / 100) + '</td></tr>').join('');
    overlay.innerHTML = '<div class="drawer lg"><div class="drawer-h"><div><h2>Edit Invoice · ' + esc(invoice.no) + '</h2><span class="docno">' + esc(invoice.jobNo || '') + ' · ' + esc(invoice.customer || '') + '</span></div><button class="x" type="button" aria-label="Close">×</button></div><div class="drawer-b"><form id="edit-trading-invoice-form"><div class="grid"><div class="fld"><label>Invoice Date</label><input id="edit-trading-invoice-date" type="date" value="' + esc(invoice.date || today()) + '"></div></div><div class="tbl-wrap" style="grid-column:1/-1"><table class="cards"><thead><tr><th>Item</th><th>Unit</th><th>Dispatched Qty</th><th>Invoice Qty</th><th>Rate</th><th>Amount</th><th>GST %</th><th>GST Amount</th><th>Total</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div><div class="trading-invoice-summary"><div class="fld"><label>Amount (₹)</label><input id="edit-invoice-amount" readonly></div><div class="fld"><label>GST (₹)</label><input id="edit-invoice-gst-amount" readonly></div><div class="fld"><label>Round Off</label><input id="edit-invoice-round" type="number" step="0.01" value="' + esc(invoice.roundOff || '0') + '"></div><div class="fld"><label>Total Amount (₹)</label><input id="edit-invoice-total" readonly></div></div></form></div><div class="drawer-f"><button type="button" class="btn" data-close-edit-invoice>Cancel</button><span class="sp"></span><button type="submit" form="edit-trading-invoice-form" class="btn btn-primary">Save Changes</button></div></div>';
    document.body.appendChild(overlay); document.body.style.overflow = 'hidden';
    const close = () => closeDrawer(); overlay.querySelector('.x').onclick = close; overlay.querySelector('[data-close-edit-invoice]').onclick = close; overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
    const form = overlay.querySelector('#edit-trading-invoice-form');
    const recalc = () => { let amount = 0, gst = 0; form.querySelectorAll('tbody tr[data-index]').forEach((row) => { const q = Number(row.querySelector('.edit-inv-qty').value) || 0; const rate = Number(row.querySelector('.edit-inv-rate').value) || 0; const value = q * rate, tax = Math.round(value * Number(row.querySelector('.edit-inv-gst').value)) / 100; row.querySelector('.edit-inv-amount').textContent = invoiceNumber(value); row.querySelector('.edit-inv-gst-amount').textContent = invoiceNumber(tax); row.querySelector('.edit-inv-total').textContent = invoiceNumber(value + tax); amount += value; gst += tax; }); const round = Number($('#edit-invoice-round').value) || 0; $('#edit-invoice-amount').value = amount.toFixed(2); $('#edit-invoice-gst-amount').value = gst.toFixed(2); $('#edit-invoice-total').value = (amount + gst + round).toFixed(2); };
    form.addEventListener('input', recalc); form.addEventListener('change', recalc); recalc();
    form.addEventListener('submit', (event) => { event.preventDefault(); const lines = []; for (const row of form.querySelectorAll('tbody tr[data-index]')) { const qty = Number(row.querySelector('.edit-inv-qty').value) || 0; if (qty < 0 || qty > (Number(row.dataset.max) || 0)) { toast('Invoice quantity cannot exceed the available dispatched quantity'); return; } if (!qty) continue; const line = rows.find((entry) => entry.index === Number(row.dataset.index)); const rate = Number(row.querySelector('.edit-inv-rate').value) || 0; lines.push({ item: line.item, unit: line.unit, qty, rate, amount: qty * rate, gstRate: Number(row.querySelector('.edit-inv-gst').value), lineIndex: line.index }); } if (!lines.length) { toast('Enter at least one invoice quantity'); return; } const amount = lines.reduce((sum, line) => sum + line.amount, 0); const gstRate = lines.every((line) => line.gstRate === lines[0].gstRate) ? lines[0].gstRate : ''; const gstAmount = lines.reduce((sum, line) => sum + Math.round(line.amount * line.gstRate) / 100, 0); const roundOff = Number($('#edit-invoice-round').value) || 0; update('invoices', invoice.id, { date: $('#edit-trading-invoice-date').value || today(), materialInvoiceLines: JSON.stringify(lines), billAmount: amount, taxable: amount, gstRate, gstAmount, roundOff, totalAmount: amount + gstAmount + roundOff }); close(); toast('Invoice updated'); route(); });
  }

  function openInvoiceCancelDialog(invoice, onCancelled) {
    if (!invoice || invoice.status === 'Cancelled') return;
    const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay invoice-cancel-overlay';
    overlay.innerHTML = '<div class="drawer invoice-cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="cancel-invoice-title"><div class="drawer-h"><div><h2 id="cancel-invoice-title">Cancel Invoice</h2><span class="docno">' + esc(invoice.no) + (invoice.customer ? ' · ' + esc(invoice.customer) : '') + '</span></div><button class="x" type="button" aria-label="Close" data-cancel-close>×</button></div><div class="drawer-b"><p class="cancel-invoice-prompt">Are you sure you want to cancel this invoice?</p><div class="fld wide"><label for="cancel-invoice-reason">Cancellation Reason <span class="req" aria-hidden="true">*</span></label><textarea id="cancel-invoice-reason" maxlength="500" placeholder="Enter the reason for cancellation"></textarea></div><p class="cancel-invoice-error" role="alert" hidden>Please enter a cancellation reason.</p></div><div class="drawer-f"><button type="button" class="btn" data-cancel-close>Keep Invoice</button><span class="sp"></span><button type="button" class="btn btn-danger" data-cancel-confirm>Cancel Invoice</button></div></div>';
    document.body.appendChild(overlay); document.body.style.overflow = 'hidden';
    const reason = overlay.querySelector('#cancel-invoice-reason'); reason.focus();
    const close = () => closeDrawer();
    overlay.querySelectorAll('[data-cancel-close]').forEach((control) => control.addEventListener('click', close));
    overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
    overlay.querySelector('[data-cancel-confirm]').addEventListener('click', () => {
      const value = reason.value.trim();
      if (!value) { overlay.querySelector('.cancel-invoice-error').hidden = false; reason.focus(); return; }
      update('invoices', invoice.id, { status: 'Cancelled', cancelDate: today(), cancelBy: ME?.name || '', cancelReason: value });
      close(); toast('Invoice cancelled'); if (onCancelled) onCancelled();
    });
  }

  function viewTradingInvoices(main, mode = 'pending') {
    const pendingMode = mode === 'pending';
    main.innerHTML = pendingMode
      ? '<div class="page-head"><div><h1>Pending Invoice</h1><p class="sub">Create invoices from dispatched item quantities.</p></div></div><div class="card"><div class="toolbar"><input class="search" id="trading-invoice-search" type="search" placeholder="Search orders, customers, items…"></div><div id="trading-invoice-rows"></div></div>'
      : '<div class="page-head"><div><h1>Invoice Master</h1><p class="sub">Trading invoices created from dispatch items.</p></div></div><div class="card"><div class="toolbar"><input class="search" id="trading-invoice-search" type="search" placeholder="Search invoices, orders, customers, items…"><select class="search" id="trading-invoice-status"><option value="">All statuses</option><option>Draft</option><option>Final</option><option>Paid</option></select></div><div id="trading-invoice-rows"></div></div>';
    const rowsEl = $('#trading-invoice-rows');
    const openInvoiceComposer = (order) => {
      const candidates = tradingPendingInvoiceItems().filter((row) => row.order.id === order.id);
      if (!candidates.length) { toast('No dispatched items are pending invoice'); return; }
      const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay';
      const lineRows = candidates.map((row) => '<tr data-index="' + row.index + '"><td>' + esc(row.item) + '</td><td>' + esc(row.unit || '—') + '</td><td>' + row.dispatchQty + '</td><td>' + row.invoicedQty + '</td><td><b>' + row.pendingQty + '</b></td><td><input type="number" class="trading-invoice-qty" min="0" max="' + row.pendingQty + '" step="any" value="' + row.pendingQty + '" aria-label="Invoice quantity for ' + esc(row.item) + '"></td><td><input type="number" class="trading-invoice-rate" min="0" step="any" value="' + row.rate + '" aria-label="Invoice rate for ' + esc(row.item) + '"></td><td class="trading-invoice-line-amount">' + invoiceNumber(row.pendingQty * row.rate) + '</td><td><select class="trading-invoice-line-gst native-select" aria-label="GST percentage for ' + esc(row.item) + '">' + O.gst.map((rate) => '<option value="' + esc(rate) + '"' + (Number(rate) === 18 ? ' selected' : '') + '>' + esc(rate) + '%</option>').join('') + '</select></td><td class="trading-invoice-line-gst-amount">' + invoiceNumber(Math.round(row.pendingQty * row.rate * 18) / 100) + '</td><td class="trading-invoice-line-total">' + invoiceNumber(row.pendingQty * row.rate + Math.round(row.pendingQty * row.rate * 18) / 100) + '</td></tr>').join('');
      overlay.innerHTML = '<div class="drawer lg"><div class="drawer-h"><div><h2>Create Invoice · ' + esc(order.no) + '</h2><span class="docno">' + esc(order.customer || '—') + ' · ' + esc(order.branch || '—') + '</span></div><button class="x" type="button" aria-label="Close">×</button></div><form class="drawer-b" id="trading-invoice-form" novalidate><div class="fld"><label for="trading-invoice-date">Invoice Date</label><input id="trading-invoice-date" type="date" value="' + today() + '" required></div><div class="tbl-wrap" style="grid-column:1/-1"><table class="cards"><thead><tr><th>Item</th><th>Unit</th><th>Dispatched Qty</th><th>Invoiced Qty</th><th>Pending Qty</th><th>Invoice Qty</th><th>Rate</th><th>Amount</th><th>GST %</th><th>GST Amount</th><th>Total</th></tr></thead><tbody>' + lineRows + '</tbody></table></div><div class="trading-invoice-summary"><div class="fld"><label for="trading-invoice-amount">Amount (₹)</label><input id="trading-invoice-amount" type="number" step="0.01" readonly></div><div class="fld"><label for="trading-invoice-gst-amount">GST (₹)</label><input id="trading-invoice-gst-amount" type="number" step="0.01" readonly></div><div class="fld"><label for="trading-invoice-round">Round Off</label><input id="trading-invoice-round" type="number" step="0.01" value="0"></div><div class="fld"><label for="trading-invoice-total">Total Amount (₹)</label><input id="trading-invoice-total" type="number" step="0.01" readonly></div></div></form><div class="drawer-f"><button type="button" class="btn" data-trading-invoice-cancel>Cancel</button><span class="sp"></span><button type="submit" form="trading-invoice-form" class="btn btn-primary">Save Invoice</button></div></div>';
      document.body.appendChild(overlay); document.body.style.overflow = 'hidden';
      overlay.querySelector('.x').onclick = closeDrawer;
      overlay.querySelector('[data-trading-invoice-cancel]').onclick = closeDrawer;
      overlay.addEventListener('click', (event) => { if (event.target === overlay) closeDrawer(); });
      const form = overlay.querySelector('#trading-invoice-form');
      const recalcTotals = () => {
        const rows = [...form.querySelectorAll('tr[data-index]')];
        const amount = rows.reduce((sum, row) => sum + (Number(row.querySelector('.trading-invoice-qty').value) || 0) * (Number(row.querySelector('.trading-invoice-rate').value) || 0), 0);
        const gst = rows.reduce((sum, row) => sum + Math.round((Number(row.querySelector('.trading-invoice-qty').value) || 0) * (Number(row.querySelector('.trading-invoice-rate').value) || 0) * Number(row.querySelector('.trading-invoice-line-gst').value)) / 100, 0);
        const round = Number(form.querySelector('#trading-invoice-round').value) || 0;
        form.querySelector('#trading-invoice-amount').value = amount.toFixed(2);
        form.querySelector('#trading-invoice-gst-amount').value = gst.toFixed(2);
        form.querySelector('#trading-invoice-total').value = (amount + gst + round).toFixed(2);
      };
      form.querySelectorAll('.trading-invoice-qty,.trading-invoice-rate').forEach((input) => input.addEventListener('input', () => {
        const row = input.closest('tr'); const qty = Number(row.querySelector('.trading-invoice-qty').value) || 0; const rate = Number(row.querySelector('.trading-invoice-rate').value) || 0;
        const amount = qty * rate; const gst = Math.round(amount * Number(row.querySelector('.trading-invoice-line-gst').value)) / 100; row.querySelector('.trading-invoice-line-amount').textContent = invoiceNumber(amount); row.querySelector('.trading-invoice-line-gst-amount').textContent = invoiceNumber(gst); row.querySelector('.trading-invoice-line-total').textContent = invoiceNumber(amount + gst); recalcTotals();
      }));
      form.querySelectorAll('.trading-invoice-line-gst').forEach((select) => select.addEventListener('change', () => select.closest('tr').querySelector('.trading-invoice-qty').dispatchEvent(new Event('input'))));
      form.querySelector('#trading-invoice-round').addEventListener('input', recalcTotals);
      recalcTotals();
      form.onsubmit = (event) => {
        event.preventDefault();
        const invoiceLines = candidates.map((pendingRow) => {
          const row = [...form.querySelectorAll('tr[data-index]')].find((tr) => Number(tr.dataset.index) === pendingRow.index);
          const qty = Number(row?.querySelector('.trading-invoice-qty')?.value) || 0;
          const rate = Number(row?.querySelector('.trading-invoice-rate')?.value) || 0;
          if (qty < 0 || qty > pendingRow.pendingQty || rate < 0) return { invalid: true };
          return qty > 0 ? { orderNo: order.no, lineIndex: pendingRow.index, item: pendingRow.item, unit: pendingRow.unit, qty, rate, amount: qty * rate, gstRate: Number(row.querySelector('.trading-invoice-line-gst').value) } : null;
        }).filter(Boolean);
        if (invoiceLines.some((line) => line.invalid)) return toast('Invoice quantity or rate is invalid');
        if (!invoiceLines.length) return toast('Enter at least one invoice quantity');
        const billAmount = invoiceLines.reduce((sum, line) => sum + line.amount, 0);
        const gstAmount = invoiceLines.reduce((sum, line) => sum + Math.round(line.amount * line.gstRate) / 100, 0);
        const gstRate = invoiceLines.every((line) => line.gstRate === invoiceLines[0].gstRate) ? invoiceLines[0].gstRate : '';
        const roundOff = Number(form.querySelector('#trading-invoice-round').value) || 0;
        const invoiceDate = form.querySelector('#trading-invoice-date').value || today();
        const invoice = insert('invoices', {
          date: invoiceDate, source: 'Trading', jobNo: order.no, customer: order.customer || '', branch: order.branch || '',
          billAmount: billAmount.toFixed(2), taxable: billAmount.toFixed(2), gstRate: String(gstRate), gstAmount: gstAmount.toFixed(2),
          roundOff: roundOff.toFixed(2), totalAmount: (billAmount + gstAmount + roundOff).toFixed(2), status: 'Draft',
          materialInvoiceLines: JSON.stringify(invoiceLines),
        }, true);
        closeDrawer(); toast('Draft invoice ' + invoice.no + ' created from dispatched items'); route();
      };
    };
    const drawPending = () => {
      const term = ($('#trading-invoice-search')?.value || '').trim().toLowerCase();
      const pending = tradingPendingInvoiceItems().filter((row) => [row.order.no, row.leadNo, row.order.customer, row.order.branch, row.item, row.unit].join(' ').toLowerCase().includes(term));
      const groups = new Map(); pending.forEach((row) => { if (!groups.has(row.order.id)) groups.set(row.order.id, { order: row.order, items: [] }); groups.get(row.order.id).items.push(row); });
      if (!groups.size) { rowsEl.innerHTML = '<div class="empty"><h3>' + (tradingPendingInvoiceItems().length ? 'No matching dispatch orders' : 'No dispatch orders pending invoice') + '</h3></div>'; return; }
      const invoiceIcon = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
      const tableRows = [...groups.values()].map(({ order, items }) => {
        const pendingQty = items.reduce((sum, row) => sum + row.pendingQty, 0);
        const pendingAmount = items.reduce((sum, row) => sum + row.pendingQty * row.rate, 0);
        const itemSummary = items.map((row) => row.item + ' × ' + row.pendingQty + (row.unit ? ' ' + row.unit : '')).join(' · ');
        return '<tr data-expand-items tabindex="0" aria-expanded="false" style="cursor:pointer"><td>' + esc(order.no) + '</td><td>' + esc(fmtDate(order.date)) + '</td><td>' + esc(String(order.leadNo || '—').split(' — ')[0]) + '</td><td>' + esc(order.customer || '—') + '</td><td>' + esc(order.branch || '—') + '</td><td>' + pendingQty + '</td><td>' + inr(pendingAmount) + '</td><td class="acts"><span class="actbtns"><button type="button" class="ib" data-create-trading-invoice="' + esc(order.id) + '" title="Create Invoice" aria-label="Create Invoice for ' + esc(order.no) + '">' + invoiceIcon + '</button></span></td></tr>' + tradingItemDetail(['Item', 'Unit', 'Dispatched Qty', 'Invoiced Qty', 'Pending Qty', 'Rate (₹)'], items.map((row) => [row.item, row.unit, row.dispatchQty, row.invoicedQty, row.pendingQty, inr(row.rate)]), 8);
      }).join('');
      rowsEl.innerHTML = '<div class="tbl-wrap"><table class="cards"><thead><tr><th>Order No.</th><th>Order Date</th><th>Lead No.</th><th>Customer</th><th>Branch</th><th>Pending Qty</th><th>Pending Amount (₹)</th><th class="acts">Actions</th></tr></thead><tbody>' + tableRows + '</tbody></table></div>';
      rowsEl.querySelectorAll('[data-create-trading-invoice]').forEach((button) => button.addEventListener('click', () => {
        const order = all('counterSales').find((entry) => entry.id === button.dataset.createTradingInvoice);
        if (order) openInvoiceComposer(order);
      }));
    };
    const openInvoiceItems = (invoice) => {
      const lines = parseLines(invoice.materialInvoiceLines);
      const rows = lines.map((line) => `<tr><td>${esc(line.item || '—')}</td><td>${esc(line.unit || '—')}</td><td>${esc(line.qty ?? '—')}</td><td>${esc(line.rate == null ? '—' : inr(line.rate))}</td><td>${esc(line.amount == null ? '—' : inr(line.amount))}</td><td>${esc((line.gstRate ?? invoice.gstRate ?? 18) + '%')}</td><td>${esc(inr(Math.round(Number(line.amount || 0) * Number(line.gstRate ?? invoice.gstRate ?? 18)) / 100))}</td><td>${esc(inr(Number(line.amount || 0) + Math.round(Number(line.amount || 0) * Number(line.gstRate ?? invoice.gstRate ?? 18)) / 100))}</td></tr>`).join('');
      const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay';
      overlay.innerHTML = `<div class="drawer lg"><div class="drawer-h"><div><h2>Invoice Items · ${esc(invoice.no)}</h2><span class="docno">${esc(invoice.jobNo || '—')} · ${esc(invoice.customer || '—')}</span></div><button class="x" type="button" aria-label="Close">×</button></div><div class="drawer-b" style="display:block"><div class="tbl-wrap"><table class="cards"><thead><tr><th>Item</th><th>Unit</th><th>Qty</th><th>Rate (₹)</th><th>Amount (₹)</th><th>GST %</th><th>GST Amount (₹)</th><th>Total (₹)</th></tr></thead><tbody>${rows || '<tr><td colspan="8">No invoice item details saved.</td></tr>'}</tbody></table></div><div class="trading-invoice-summary"><div class="fld"><label>Amount (₹)</label><input readonly value="${esc(invoice.billAmount || invoice.taxable || '0')}"></div><div class="fld"><label>GST (₹)</label><input readonly value="${esc(invoice.gstAmount || '0')}"></div><div class="fld"><label>Round Off</label><input readonly value="${esc(invoice.roundOff || '0')}"></div><div class="fld"><label>Total Amount (₹)</label><input readonly value="${esc(invoice.totalAmount || invoice.billAmount || '0')}"></div></div></div><div class="drawer-f"><button type="button" class="btn" data-close-invoice-items>Close</button><span class="sp"></span><button type="button" class="btn btn-primary" data-download-invoice-popup>Download PDF</button></div></div>`;
      document.body.appendChild(overlay); document.body.style.overflow = 'hidden';
      overlay.querySelector('.x').onclick = closeDrawer; overlay.querySelector('[data-close-invoice-items]').onclick = closeDrawer;
      overlay.addEventListener('click', (event) => { if (event.target === overlay) closeDrawer(); });
      overlay.querySelector('[data-download-invoice-popup]').onclick = () => downloadInvoicePdf(invoice);
    };
    const drawMaster = () => {
      const term = ($('#trading-invoice-search')?.value || '').trim().toLowerCase(); const status = $('#trading-invoice-status')?.value || '';
      const invoices = all('invoices').filter((invoice) => invoice.source === 'Trading' && (!status || invoice.status === status) && [invoice.no, invoice.jobNo, invoice.customer, invoice.branch, invoice.status, ...parseLines(invoice.materialInvoiceLines).map((line) => line.item)].join(' ').toLowerCase().includes(term));
      const invoicePdfIcon = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>';
      rowsEl.innerHTML = invoices.length ? '<div class="tbl-wrap"><table class="cards"><thead><tr><th>Invoice No.</th><th>Invoice Date</th><th>Order No.</th><th>Customer</th><th>Branch</th><th>Items</th><th>Amount</th><th>GST</th><th>Total</th><th>Cancel Date</th><th>Cancel By</th><th>Cancel Reason</th><th>Actions</th></tr></thead><tbody>' + invoices.map((invoice) => {
        const lines = parseLines(invoice.materialInvoiceLines); const summary = lines.length ? lines.length + ' item' + (lines.length === 1 ? '' : 's') : '—';
        return '<tr data-expand-items tabindex="0" aria-expanded="false" style="cursor:pointer"><td>' + esc(invoice.no) + '</td><td>' + esc(fmtDate(invoice.date)) + '</td><td>' + esc(invoice.jobNo || '—') + '</td><td>' + esc(invoice.customer || '—') + '</td><td>' + esc(invoice.branch || '—') + '</td><td>' + summary + '</td><td>' + invoiceNumber(invoice.billAmount || invoice.taxable) + '</td><td>' + invoiceNumber(invoice.gstAmount || 0) + '</td><td>' + invoiceNumber(invoice.totalAmount || invoice.billAmount) + '</td><td>' + (invoice.cancelDate ? esc(fmtDate(invoice.cancelDate)) : '—') + '</td><td>' + esc(invoice.cancelBy || '—') + '</td><td>' + esc(invoice.cancelReason || '—') + '</td><td class="acts"><span class="actbtns"><button type="button" class="ib" data-edit-trading-invoice="' + esc(invoice.id) + '" title="Edit invoice" aria-label="Edit invoice">' + IC.edit + '</button><button type="button" class="ib ib-del" data-cancel-trading-invoice="' + esc(invoice.id) + '" title="Cancel invoice" aria-label="Cancel invoice">×</button><button type="button" class="ib" data-download-trading-invoice="' + esc(invoice.id) + '" title="Download invoice PDF" aria-label="Download invoice PDF">' + invoicePdfIcon + '</button></span></td></tr>' + tradingItemDetail(['Item', 'Unit', 'Qty', 'Rate', 'Amount'], lines.map((line) => [line.item, line.unit, line.qty, invoiceNumber(line.rate), invoiceNumber(line.amount)]), 10);
      }).join('') + '</tbody></table></div>' : '<div class="empty"><h3>No Trading invoices' + (status || term ? ' match' : ' yet') + '</h3></div>';
      rowsEl.querySelectorAll('[data-view-trading-invoice-items]').forEach((button) => button.addEventListener('click', () => { const invoice = invoices.find((entry) => entry.id === button.dataset.viewTradingInvoiceItems); if (invoice) openInvoiceItems(invoice); }));
      rowsEl.querySelectorAll('[data-edit-trading-invoice]').forEach((button) => button.addEventListener('click', () => { const invoice = invoices.find((entry) => entry.id === button.dataset.editTradingInvoice); if (invoice) openTradingInvoiceEditor(invoice); }));
      rowsEl.querySelectorAll('[data-cancel-trading-invoice]').forEach((button) => button.addEventListener('click', () => { const invoice = invoices.find((entry) => entry.id === button.dataset.cancelTradingInvoice); if (invoice) openInvoiceCancelDialog(invoice, drawMaster); }));
      rowsEl.querySelectorAll('[data-download-trading-invoice]').forEach((button) => button.addEventListener('click', () => { const invoice = invoices.find((entry) => entry.id === button.dataset.downloadTradingInvoice); if (invoice) downloadInvoicePdf(invoice); }));
    };
    bindTradingItemRows(rowsEl);
    $('#trading-invoice-search').addEventListener('input', pendingMode ? drawPending : drawMaster);
    if (!pendingMode) $('#trading-invoice-status').addEventListener('change', drawMaster);
    if (pendingMode) drawPending(); else drawMaster();
  }

  function viewMaterialInvoices(main) {
    const totals = new Map();
    all('challans').filter((c) => c.materialType !== 'Return' && c.jobNo).forEach((c) => {
      const lines = parseLines(c.lines);
      (lines.length ? lines : [{ item: c.items || '—', qty: 0, unit: '' }]).forEach((x) => {
        const item = x.item || '—'; const unit = x.unit || ''; const key = c.jobNo + '|' + item + '|' + unit;
        const row = totals.get(key) || { jobNo: c.jobNo, customer: c.customer || '—', item, unit, issue: 0, returned: 0 };
        row.issue += Number(x.qty) || 0; totals.set(key, row);
      });
    });
    all('challans').filter((c) => c.materialType === 'Return' && c.jobNo).forEach((c) => {
      parseLines(c.lines).forEach((x) => {
        const key = c.jobNo + '|' + (x.item || '—') + '|' + (x.unit || ''); const row = totals.get(key);
        if (row) row.returned += Number(x.qty) || 0;
      });
    });
    const rows = [...totals.values()].filter((r) => r.issue - r.returned > 0);
    const selected = new Set();
    main.innerHTML = '<div class="page-head"><div><h1>Material Invoice</h1><p class="sub">Select material items by job to create an invoice.</p></div><button class="btn btn-primary" id="create-material-invoice" disabled>Create Material Invoice</button></div><div class="card"><div class="toolbar"><input class="search" id="material-invoice-search" type="search" placeholder="Search material invoices…"></div><div id="material-invoice-rows"></div></div>';
    const draw = () => {
      const q = ($('#material-invoice-search')?.value || '').toLowerCase();
      const filtered = rows.filter((r) => [r.jobNo, r.customer, r.item, r.unit].join(' ').toLowerCase().includes(q));
      const groups = new Map(); filtered.forEach((r) => { if (!groups.has(r.jobNo)) groups.set(r.jobNo, []); groups.get(r.jobNo).push(r); });
      let html = '<div class="tbl-wrap"><table class="cards"><thead><tr><th>Job No.</th><th>Customer</th><th>Item</th><th>Unit</th><th>Issue</th><th>Return</th><th>Balance</th><th>Action</th></tr></thead><tbody>';
      groups.forEach((items, jobNo) => { html += '<tr class="group-row"><th colspan="8" style="text-align:left;background:#f1f5f9">Job No: ' + esc(jobNo) + '</th></tr>'; items.forEach((r) => { const key = jobNo + '|' + r.item + '|' + r.unit; html += '<tr><td>' + esc(jobNo) + '</td><td>' + esc(r.customer) + '</td><td>' + esc(r.item) + '</td><td>' + esc(r.unit || '—') + '</td><td>' + r.issue + '</td><td>' + r.returned + '</td><td><b>' + (r.issue - r.returned) + '</b></td><td><input type="checkbox" class="material-invoice-select" data-key="' + esc(key) + '"></td></tr>'; }); });
      html += '</tbody></table></div>'; $('#material-invoice-rows').innerHTML = groups.size ? html : '<div class="empty"><h3>No material pending invoice</h3></div>';
      $('#create-material-invoice').disabled = !selected.size;
      document.querySelectorAll('.material-invoice-select').forEach((el) => { el.checked = selected.has(el.dataset.key); el.onchange = () => { el.checked ? selected.add(el.dataset.key) : selected.delete(el.dataset.key); $('#create-material-invoice').disabled = !selected.size; }; });
    };
    $('#material-invoice-search').oninput = draw;
    $('#create-material-invoice').onclick = () => {
      const chosen = rows.filter((r) => selected.has(r.jobNo + '|' + r.item + '|' + r.unit)); if (!chosen.length) return;
      const amount = chosen.reduce((sum, r) => sum + (r.issue - r.returned) * (Number(r.rate) || 0), 0);
      openForm('invoices', null, { date: today(), jobNo: chosen[0].jobNo, customer: chosen[0].customer, source: 'Material', billAmount: String(amount || ''), selectedMaterials: JSON.stringify(chosen), pendingMaterialInvoice: true });
    };
    draw();
  }

  function viewSubtasks(main, q, item = {}) {
    const rows = []; all('serviceJobs').forEach((j) => parseSubs(j.subtasks).forEach((t, i) => rows.push({ ...t, photos: t.photos || [], n: i + 1, job: j, rec: j, itemIndex: i, detail: t.task, date: t.assigned, inlineIndex: rows.length, status: subStatus(t) })));
    const invoiceMode = item.id === 'pending-invoice';
    if (invoiceMode) {
      const billed = new Set();
      all('invoices').forEach((invoice) => {
        if (invoice.status === 'Cancelled') return;
        let selected = [];
        try { selected = JSON.parse(invoice.selectedItems || '[]'); } catch (e) { /* older invoice */ }
        if (!Array.isArray(selected)) return;
        selected.forEach((task) => billed.add((task.job?.no || invoice.jobNo || '') + '|' + task.task + '|' + (task.assigned || '')));
      });
      for (let i = rows.length - 1; i >= 0; i--) if (subStatus(rows[i]) !== 'Completed' || taskAmount(rows[i]) <= 0 || billed.has(rows[i].job.no + '|' + rows[i].task + '|' + (rows[i].assigned || ''))) rows.splice(i, 1);
    }
    const materialByJob = invoiceMode ? pendingInvoiceMaterials() : new Map();
    const selectedMaterialItems = new Set();
    const openGroups = new Set();
    const materialKey = (jobNo, row) => jobNo + '|' + row.item + '|' + row.unit;
    const materialSection = (jobNo) => {
      const collapsed = !openGroups.has(jobNo);
      const rowStyle = collapsed ? ' style="display:none"' : '';
      const available = [...(materialByJob.get(jobNo)?.values() || [])].filter((row) => pendingMaterialQty(row) > 0);
      if (!available.length) return `<tr${rowStyle}><td colspan="15" style="padding:12px 16px"><strong>Material</strong><p class="hint">No material issued for this job.</p></td></tr>`;
      return `<tr${rowStyle}><td colspan="14"><div style="padding:12px 8px"><strong>Material</strong><div class="tbl-wrap"><table class="infotbl" style="width:100%;margin-top:8px"><thead><tr><th>Item</th><th>Unit</th><th>Qty</th><th>Issue</th><th>Return</th><th>Balance</th><th>Invoice Qty</th><th>Pending Invoice Qty</th><th>Actions</th></tr></thead><tbody>${available.map((row) => `<tr><td>${esc(row.item)}</td><td>${esc(row.unit || '—')}</td><td>${row.issue}</td><td>${row.issue}</td><td>${row.returned}</td><td>${row.issue - row.returned}</td><td>${row.invoiced}</td><td>${Math.max(0, row.issue - row.returned - row.invoiced)}</td><td><input type="checkbox" class="material-pending-select" data-key="${esc(materialKey(jobNo, row))}" aria-label="Select ${esc(row.item)}"${pendingMaterialQty(row) <= 0 ? ' disabled title="Already invoiced"' : ''}></td></tr>`).join('')}</tbody></table></div></div></td></tr>`;
    };
    const people = [...new Set(rows.map((r) => r.assignee).filter(Boolean))].sort();
    const branches = [...new Set([...all('branches').map((r) => r.name), ...all('serviceJobs').map((r) => r.branch)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    let active = item.id === 'subtasks' ? '' : item.taskStatus || q.get('status') || ''; let who = ''; let selectedBranch = ''; let term = ''; let groupBy = 'job'; let assignedFrom = ''; let assignedTo = ''; let completedFrom = ''; let completedTo = ''; let page = 1; const pageSize = 20; const selectedInvoiceItems = new Set(); let firstTaskDraw = true;
    main.innerHTML = `<div class="page-head"><div><h1>${esc(item.label || 'Tasks')}</h1></div></div>
      <div class="card"><div class="toolbar"><input class="search" type="search" placeholder="Search tasks…" id="q" aria-label="Search tasks">
      <select class="search" id="who" style="max-width:220px" aria-label="Assignee"><option value="">All assignees</option>${people.map((p) => `<option>${esc(p)}</option>`).join('')}</select>
      <select class="search" id="branch-filter" style="max-width:220px" aria-label="Branch"><option value="">All branches</option>${branches.map((branch) => `<option>${esc(branch)}</option>`).join('')}</select>
      ${!invoiceMode ? `<label class="task-group-control">Group by <select id="task-group-by" aria-label="Group by"><option value="job">Job No.</option><option value="assignee">Assignee</option><option value="client">Client</option><option value="date">Assign Date</option></select></label>` : ''}
      ${item.id === 'pending-tasks' ? '' : item.id === 'completed-tasks' ? `<div class="chips" role="group" aria-label="Filter by status"><button type="button" class="chip on" data-s="Completed" aria-pressed="true">Completed<b>${rows.filter((r) => subStatus(r) === 'Completed').length}</b></button></div>` : `<div class="chips" role="group" aria-label="Filter by status"><button type="button" class="chip" data-s="">All<b>${rows.length}</b></button>${SUB_ST.map((s) => `<button type="button" class="chip" data-s="${s}">${s}<b>${rows.filter((r) => subStatus(r) === s).length}</b></button>`).join('')}</div>`}</div>${invoiceMode ? '<div class="invoice-actions" id="invoice-actions" hidden><button type="button" class="btn btn-primary" data-create-invoice disabled>Create Invoice</button></div>' : ''}<div id="rows"></div></div>`;
    if (!invoiceMode) {
      const search = $('#q', main);
      const button = document.createElement('button');
      button.type = 'button'; button.id = 'task-filter-toggle'; button.className = 'task-filter-toggle';
      button.setAttribute('aria-label', 'Open filters'); button.setAttribute('aria-expanded', 'false');
      button.textContent = '⚙'; search.after(button);
      const backdrop = document.createElement('div'); backdrop.className = 'task-filter-backdrop'; backdrop.hidden = true;
      const panel = document.createElement('aside'); panel.className = 'task-filter-panel'; panel.hidden = true;
      panel.setAttribute('aria-label', 'Task filters');
      panel.innerHTML = '<div class="task-filter-head"><h2>Filters</h2><button type="button" id="task-filter-close" aria-label="Close filters">×</button></div><div class="task-filter-body"><div id="task-filter-controls"></div><h3>Assigned Date</h3><div class="task-filter-dates"><label>From<input type="date" id="assigned-from"></label><label>To<input type="date" id="assigned-to"></label></div>' + (item.id === 'pending-tasks' ? '' : '<h3>Completed Date</h3><div class="task-filter-dates"><label>From<input type="date" id="completed-from"></label><label>To<input type="date" id="completed-to"></label></div>') + '</div><div class="task-filter-foot"><button type="button" class="btn" id="task-filter-clear">Clear filters</button><button type="button" class="btn btn-primary" id="task-filter-done">Done</button></div>';
      main.append(backdrop, panel);
      const controls = $('#task-filter-controls', panel);
      const assignee = $('#who', main); assignee.removeAttribute('style'); assignee.classList.remove('search');
      const assigneeLabel = document.createElement('label'); assigneeLabel.textContent = 'Assignee'; assigneeLabel.appendChild(assignee); controls.appendChild(assigneeLabel);
      const branchSelect = $('#branch-filter', main); branchSelect.removeAttribute('style'); branchSelect.classList.remove('search');
      const branchLabel = document.createElement('label'); branchLabel.textContent = 'Branch'; branchLabel.appendChild(branchSelect); controls.appendChild(branchLabel);
      const group = $('.task-group-control', main);
      if (group) {
        group.remove();
        const groupTitle = document.createElement('div'); groupTitle.className = 'task-filter-group-title'; groupTitle.textContent = 'Group by';
        const groupButtons = document.createElement('div'); groupButtons.className = 'task-filter-group-buttons'; groupButtons.setAttribute('role', 'group'); groupButtons.setAttribute('aria-label', 'Group by');
        [['job', 'Job No.'], ['assignee', 'Assignee'], ['client', 'Client'], ['date', 'Assign Date']].forEach(([value, label]) => {
          const option = document.createElement('button'); option.type = 'button'; option.dataset.group = value; option.textContent = label;
          option.className = value === groupBy ? 'on' : ''; option.setAttribute('aria-pressed', String(value === groupBy));
          option.addEventListener('click', () => {
            groupBy = value; page = 1;
            groupButtons.querySelectorAll('button').forEach((entry) => { const selected = entry.dataset.group === value; entry.classList.toggle('on', selected); entry.setAttribute('aria-pressed', String(selected)); });
            draw();
          });
          groupButtons.appendChild(option);
        });
        controls.append(groupTitle, groupButtons);
      }
      const chips = $('.chips', main); if (chips) controls.appendChild(chips);
      const setOpen = (open) => { panel.hidden = !open; backdrop.hidden = !open; button.setAttribute('aria-expanded', String(open)); if (open) assignee.focus(); else button.focus(); };
      button.addEventListener('click', () => setOpen(true));
      $('#task-filter-close', panel).addEventListener('click', () => setOpen(false));
      $('#task-filter-done', panel).addEventListener('click', () => setOpen(false));
      backdrop.addEventListener('click', () => setOpen(false));
      panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') setOpen(false); });
      [['assigned-from', (value) => assignedFrom = value], ['assigned-to', (value) => assignedTo = value], ['completed-from', (value) => completedFrom = value], ['completed-to', (value) => completedTo = value]].forEach(([id, setter]) => {
        const input = $('#' + id, panel); if (input) input.addEventListener('change', () => { setter(input.value); page = 1; draw(); });
      });
      $('#task-filter-clear', panel).addEventListener('click', () => {
        who = ''; selectedBranch = ''; groupBy = 'job'; assignedFrom = assignedTo = completedFrom = completedTo = '';
        assignee.value = ''; branchSelect.value = ''; panel.querySelectorAll('[data-group]').forEach((entry) => { const selected = entry.dataset.group === 'job'; entry.classList.toggle('on', selected); entry.setAttribute('aria-pressed', String(selected)); });
        panel.querySelectorAll('input[type="date"]').forEach((input) => { input.value = ''; });
        page = 1; draw();
      });
    }
    const table = $('#rows');
    const openPendingDetails = (jobNo) => {
      const job = all('serviceJobs').find((entry) => entry.no === jobNo);
      if (!job) return;
      const tasks = rows.filter((row) => row.job.no === jobNo);
      const materials = [...(materialByJob.get(jobNo)?.values() || [])].filter((row) => pendingMaterialQty(row) > 0);
      closeDrawer();
      const overlay = document.createElement('div');
      overlay.className = 'overlay'; overlay.id = 'overlay';
      overlay.innerHTML = `<div class="drawer lg" role="dialog" aria-modal="true" aria-labelledby="pending-job-title">
        <div class="drawer-h"><div><h2 id="pending-job-title">Job No: ${esc(job.no)}</h2><span class="docno">Dt. ${esc(fmtDate(job.date).replaceAll('-', '/'))} | Lead No: ${esc(String(job.leadNo || '—').split(/\s+[—–-]\s+/)[0])}</span></div><button class="x" type="button" data-close-pending aria-label="Close">×</button></div>
        <div class="drawer-b" style="display:block">
          <h3 class="infoh">Completed Tasks Without Invoice</h3>
          <div class="tbl-wrap"><table class="infotbl"><thead><tr><th>Particular</th><th>Assigned Date</th><th>Assignee</th><th>Qty</th><th>Rate</th><th>Amount</th><th>Actions</th></tr></thead><tbody>${tasks.map((row) => `<tr><td>${esc(row.task)}</td><td>${esc(fmtDate(row.assigned))}</td><td>${esc(row.assignee || '—')}</td><td>${esc(taskQty(row))}</td><td>${esc(row.rate ?? '—')}</td><td>${esc(taskAmount(row).toFixed(2))}</td><td><input type="checkbox" class="invoice-select" data-invoice-key="${esc(row.job.id + ':' + row.itemIndex)}" aria-label="Select task ${esc(row.task)}"${selectedInvoiceItems.has(row.job.id + ':' + row.itemIndex) ? ' checked' : ''}></td></tr>`).join('') || '<tr><td colspan="7">No pending tasks.</td></tr>'}</tbody></table></div>
          <h3 class="infoh">Material</h3>
          <div class="tbl-wrap"><table class="infotbl"><thead><tr><th>Item</th><th>Unit</th><th>Qty</th><th>Issue</th><th>Return</th><th>Balance</th><th>Invoice Qty</th><th>Pending Invoice Qty</th><th>Actions</th></tr></thead><tbody>${materials.map((row) => `<tr><td>${esc(row.item)}</td><td>${esc(row.unit || '—')}</td><td>${row.issue}</td><td>${row.issue}</td><td>${row.returned}</td><td>${row.issue - row.returned}</td><td>${row.invoiced}</td><td>${Math.max(0, row.issue - row.returned - row.invoiced)}</td><td><input type="checkbox" class="material-pending-select" data-key="${esc(materialKey(jobNo, row))}" aria-label="Select material ${esc(row.item)}"${selectedMaterialItems.has(materialKey(jobNo, row)) ? ' checked' : ''}${pendingMaterialQty(row) <= 0 ? ' disabled title="Already invoiced"' : ''}></td></tr>`).join('') || '<tr><td colspan="9">No material issued for this job.</td></tr>'}</tbody></table></div>
        </div><div class="drawer-f"><button class="btn" type="button" data-close-pending>Close</button><button class="btn btn-primary" type="button" data-popup-create>Create Invoice</button></div></div>`;
      document.body.appendChild(overlay);
      document.body.style.overflow = 'hidden';
      const syncCreate = () => {
        const enabled = selectedInvoiceItems.size || selectedMaterialItems.size;
        const mainButton = $('#invoice-actions [data-create-invoice]');
        if (mainButton) mainButton.disabled = !enabled;
        overlay.querySelector('[data-popup-create]').disabled = !enabled;
      };
      syncCreate();
      overlay.addEventListener('change', (event) => {
        const cb = event.target.closest('.invoice-select, .material-pending-select');
        if (!cb) return;
        const selected = cb.classList.contains('invoice-select') ? selectedInvoiceItems : selectedMaterialItems;
        const key = cb.classList.contains('invoice-select') ? cb.dataset.invoiceKey : cb.dataset.key;
        cb.checked ? selected.add(key) : selected.delete(key);
        syncCreate();
      });
      overlay.addEventListener('click', (event) => {
        if (event.target.closest('[data-close-pending]')) closeDrawer();
        if (event.target.closest('[data-popup-create]')) $('#invoice-actions [data-create-invoice]')?.click();
      });
      overlay.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeDrawer(); });
    };
    const draw = () => {
      const scrollLeft = table.querySelector('.tbl-wrap')?.scrollLeft || 0;
      const t = term.toLowerCase();
      const list = rows.filter((r) => (!item.taskStatus || subStatus(r) === item.taskStatus) && (!active || subStatus(r) === active) && (!who || r.assignee === who) && (!selectedBranch || r.job.branch === selectedBranch) && (!assignedFrom || normaliseTaskDate(r.assigned) >= assignedFrom) && (!assignedTo || normaliseTaskDate(r.assigned) <= assignedTo) && (!completedFrom || normaliseTaskDate(r.completed) >= completedFrom) && (!completedTo || normaliseTaskDate(r.completed) <= completedTo) && (!t || [r.task, r.assignee, r.remarks, r.job.no, r.job.leadNo, r.job.customer, r.job.site, r.job.branch].join(' ').toLowerCase().includes(t)))
        .sort((a, b) => { if (invoiceMode) return String(b.assigned || '').localeCompare(String(a.assigned || '')); const key = (r) => groupBy === 'assignee' ? r.assignee || 'Unassigned' : groupBy === 'client' ? r.job.customer || 'No client' : groupBy === 'date' ? r.assigned || '' : r.job.no || ''; const order = groupBy === 'date' ? String(key(b)).localeCompare(String(key(a))) : String(key(a)).localeCompare(String(key(b)), undefined, { numeric: true }); return order || String(b.assigned || '').localeCompare(String(a.assigned || '')); });
      if (invoiceMode) {
        const grouped = [...new Map([...list.map((row) => [row.job.no, row.job]), ...all('serviceJobs').filter((job) => [...(materialByJob.get(job.no)?.values() || [])].some((row) => pendingMaterialQty(row) > 0)).map((job) => [job.no, job])]).values()];
        page = Math.min(page, Math.max(1, Math.ceil(grouped.length / pageSize)));
        const pageJobs = grouped.slice((page - 1) * pageSize, page * pageSize);
        table.innerHTML = grouped.length ? `<div class="tbl-wrap"><table class="cards"><thead><tr><th>Job No.</th><th>Date</th><th>Lead No.</th><th>Branch</th><th>Customer</th><th>Tasks</th><th>Material</th><th class="acts">Actions</th></tr></thead><tbody>${pageJobs.map((job) => `<tr data-popup-job="${esc(job.no)}" style="cursor:pointer"><td class="no">${esc(job.no)}</td><td>${esc(fmtDate(job.date).replaceAll('-', '/'))}</td><td>${esc(String(job.leadNo || '—').split(/\s+[—–-]\s+/)[0])}</td><td>${esc(job.branch || '—')}</td><td>${esc(job.customer || '—')}</td><td>${list.filter((row) => row.job.no === job.no).length}</td><td>${[...(materialByJob.get(job.no)?.values() || [])].filter((row) => pendingMaterialQty(row) > 0).length}</td><td class="acts"><button type="button" class="btn btn-sm" data-popup-job="${esc(job.no)}">View</button></td></tr>`).join('')}</tbody></table></div>${paginationHtml(grouped.length, page, pageSize)}` : '<div class="empty"><h3>No pending invoice jobs</h3></div>';
        enableTableDragScroll(table);
      const wrapper = table.querySelector('.tbl-wrap'); if (wrapper) { wrapper.scrollLeft = firstTaskDraw ? 0 : scrollLeft; firstTaskDraw = false; }
        main.querySelectorAll('.chip').forEach((chip) => { chip.classList.toggle('on', chip.dataset.s === active); chip.setAttribute('aria-pressed', chip.dataset.s === active); });
        return;
      }
      const groupKey = (r) => groupBy === 'assignee' ? r.assignee || 'Unassigned' : groupBy === 'client' ? r.job.customer || 'No client' : groupBy === 'date' ? r.assigned || '' : r.job.no || '';
      const groupLabel = (r) => groupBy === 'assignee' ? 'Assignee: ' + groupKey(r) : groupBy === 'client' ? 'Client: ' + groupKey(r) : groupBy === 'date' ? 'Assign Date: ' + (r.assigned ? fmtDate(r.assigned) : 'No date') : 'Job No: ' + groupKey(r);
      page = Math.min(page, Math.max(1, Math.ceil(list.length / pageSize)));
      const pageRows = list.slice((page - 1) * pageSize, page * pageSize);
      table.innerHTML = list.length ? `${item.id === 'pending-tasks' ? '<div class="invoice-actions" data-pending-actions hidden><button type="button" class="btn btn-primary" data-update-pending-task>Update</button></div>' : ''}<div class="tbl-wrap"><table class="cards job-items-table${invoiceMode ? " invoice-mode" : ""}"><thead><tr><th>Job No</th><th>Branch</th><th>Customer</th><th>Location</th><th>Particular</th><th>Assigned Date</th><th>Assignee</th><th class="col-complete">Complete Date</th><th class="col-rate">Rate</th><th class="col-qty">Qty</th><th class="col-amount">Amount</th><th class="col-remarks">Remarks</th><th class="col-photos">Photos (max 5)</th><th>Status</th><th class="acts">Actions</th></tr></thead><tbody>${pageRows.map((r, i) => (i === 0 || groupKey(pageRows[i - 1]) !== groupKey(r) ? `<tr class="group-row"><th colspan="15" style="text-align:left;background:#f1f5f9">${invoiceMode ? `<button type="button" data-toggle-job="${esc(r.job.no)}" aria-expanded="${openGroups.has(r.job.no)}" style="border:0;background:none;color:#B91C1C;font:inherit;font-weight:600;cursor:pointer;text-align:left;padding:3px 0">${openGroups.has(r.job.no) ? '▾' : '▸'} Job No: ${esc(r.job.no)} · Dt. ${esc(fmtDate(r.job.date).replaceAll('-', '/'))} | Lead No: ${esc(r.job.leadNo || '—')}</button>` : `<span class="task-group-value">${esc(groupLabel(r))}</span>`}</th></tr>` : '') + `<tr class="${subStatus(r) === 'Completed' ? 'task-completed' : 'task-pending'}" data-job-item-row="${r.inlineIndex}"${invoiceMode && !openGroups.has(r.job.no) ? ' style="display:none"' : ''}><td class="no" data-label="Job No">${esc(r.job.no)}</td><td data-label="Branch">${esc(r.job.branch || '—')}</td><td data-label="Customer">${esc(r.job.customer)}</td><td data-label="Location">${esc(r.job.site || '')}</td><td data-label="Particular">${esc(r.task)}</td><td data-label="Assigned Date">${esc(fmtDate(r.assigned))}</td><td data-label="Assignee">${esc(r.assignee || '—')}</td><td class="col-complete" data-label="Complete Date">${commonJobCell(r, 'completed')}</td><td class="col-rate" data-label="Rate">${invoiceMode ? esc(r.rate ?? '—') : commonJobCell(r, 'rate')}</td><td class="col-qty" data-label="Qty">${invoiceMode ? esc(taskQty(r)) : commonJobCell(r, 'qty')}</td><td class="col-amount" data-label="Amount">${esc(taskAmount(r).toFixed(2))}</td><td class="col-remarks" data-label="Remarks">${invoiceMode ? esc(r.remarks || '—') : commonJobCell(r, 'remarks')}</td><td class="col-photos" data-label="Photos">${commonJobCell(r, 'photos')}</td><td data-label="Status">${badge(subStatus(r))}</td><td class="acts" data-label="Actions"><span class="actbtns">${invoiceMode ? '<input type="checkbox" class="invoice-select" data-invoice-key="' + r.job.id + ':' + r.itemIndex + '" aria-label="Select task">' : ''}<button type="button" class="ib" data-rowact="view" data-ent="serviceJobs" data-id="${r.job.id}" aria-label="View job ${esc(r.job.no)}" title="View job">${IC.view}</button><button type="button" class="ib" data-rowact="edit" data-ent="serviceJobs" data-id="${r.job.id}" aria-label="Edit job ${esc(r.job.no)}" title="Edit job">${IC.edit}</button>${billedTask(r.job.no, r) ? '': '<button type="button" class="ib ib-del" data-delitem="' + esc(r.job.id) + '" data-n="' + r.n + '" aria-label="Delete task ' + esc(r.task) + '" title="Delete">' + IC.del + '</button>'}</span></td></tr>` + (invoiceMode && (i === pageRows.length - 1 || pageRows[i + 1].job.no !== r.job.no) ? materialSection(r.job.no) : '')).join('')}</tbody></table></div>${paginationHtml(list.length, page, pageSize)}`
        : `<div class="empty"><h3>${rows.length ? 'No matches' : 'No tasks yet'}</h3><p>${rows.length ? 'Try another filter.' : 'Open a job and use “+ Add task”.'}</p></div>`;
      table.querySelectorAll('.invoice-select').forEach((el) => { el.checked = selectedInvoiceItems.has(el.dataset.invoiceKey); });
      table.querySelectorAll('.material-pending-select').forEach((el) => { el.checked = selectedMaterialItems.has(el.dataset.key); });
      const wrapper = table.querySelector('.tbl-wrap');
      if (wrapper) wrapper.scrollLeft = scrollLeft;
      requestAnimationFrame(() => growAll(table));
      main.querySelectorAll('.chip').forEach((c) => {
        const on = c.dataset.s === active;
        c.classList.toggle('on', on);
        c.setAttribute('aria-pressed', on);
        if (c.dataset.s) c.querySelector('b').textContent = rows.filter((r) => subStatus(r) === c.dataset.s).length;
      });
    };
    table.addEventListener('click', (e) => { const row = e.target.closest('[data-popup-job]'); if (row && invoiceMode) openPendingDetails(row.dataset.popupJob); });
    table.addEventListener('click', (e) => { const btn = e.target.closest('[data-toggle-job]'); if (!btn) return; const jobNo = btn.dataset.toggleJob; openGroups.has(jobNo) ? openGroups.delete(jobNo) : openGroups.add(jobNo); draw(); });
    table.addEventListener('change', (e) => { const cb = e.target.closest('.invoice-select, .material-pending-select'); if (!cb) return; const selected = cb.classList.contains('invoice-select') ? selectedInvoiceItems : selectedMaterialItems; const key = cb.classList.contains('invoice-select') ? cb.dataset.invoiceKey : cb.dataset.key; cb.checked ? selected.add(key) : selected.delete(key); const button = $('#invoice-actions [data-create-invoice]'); if (button) button.disabled = !selectedInvoiceItems.size && !selectedMaterialItems.size; });
    $('#invoice-actions [data-create-invoice]')?.addEventListener('click', () => { const chosen = rows.filter((r) => selectedInvoiceItems.has(r.job.id + ':' + r.itemIndex)); const material = [...materialByJob.entries()].flatMap(([jobNo, items]) => [...items.values()].filter((row) => selectedMaterialItems.has(materialKey(jobNo, row))).map((row) => ({ ...row, jobNo }))); if (!chosen.length && !material.length) return; const jobNo = chosen[0]?.job.no || material[0].jobNo; if (chosen.some((row) => row.job.no !== jobNo) || material.some((row) => row.jobNo !== jobNo)) { toast('Select tasks and material from one job'); return; } const job = all('serviceJobs').find((row) => row.no === jobNo); const amount = chosen.reduce((sum, row) => sum + taskAmount(row), 0); openForm('invoices', null, { date: today(), jobNo, customer: job?.customer || '', branch: job?.branch || '', source: 'Service', billAmount: String(amount || ''), selectedItems: JSON.stringify(chosen.map((row) => ({ task: row.task, assigned: row.assigned, assignee: row.assignee, completed: row.completed, qty: taskQty(row), rate: Number(row.rate) || 0, amount: taskAmount(row), job: { no: row.job.no } }))), selectedMaterials: JSON.stringify(material), pendingTaskInvoice: true }); });
    table.addEventListener('click', (e) => { const btn = e.target.closest('[data-page]'); if (!btn || btn.disabled) return; page = Number(btn.dataset.page); draw(); });
    wireJobItemEditors(table, rows, item.id === 'pending-tasks' ? route : draw, { explicitUpdate: item.id === 'pending-tasks' });
    table.addEventListener('input', onGrow);
    $('#q').addEventListener('input', (e) => { term = e.target.value; page = 1; draw(); });
    $('#who').addEventListener('change', (e) => { who = e.target.value; page = 1; draw(); });
    $('#branch-filter').addEventListener('change', (e) => { selectedBranch = e.target.value; page = 1; draw(); });
    $('#task-group-by')?.addEventListener('change', (e) => { groupBy = e.target.value; page = 1; draw(); });
    $('#rows').addEventListener('click', (e) => {
      const d = e.target.closest('[data-delitem]'); if (!d) return; e.stopPropagation();
      const job = all('serviceJobs').find((j) => j.id === d.dataset.delitem); if (!job) return;
      const items = parseSubs(job.subtasks); const it = items[+d.dataset.n - 1];
      if (billedTask(job.no, it)) { toast('This task has been invoiced and cannot be deleted.'); return; }
      if (!window.confirm(`Delete task "${it ? it.task : ''}" from ${job.no}?`)) return;
      items.splice(+d.dataset.n - 1, 1); setField('serviceJobs', job.id, 'subtasks', JSON.stringify(items));
      toast('Job item deleted'); route();
    });
    main.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => { active = c.dataset.s; page = 1; draw(); }));
    draw();
  }
  function tradingParts(job) {
    return String(job.items || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  }

  function listedJobItems(ent, job) {
    return ent === 'rentalJobs' ? (job.dgUnit ? [job.dgUnit] : []) : tradingParts(job);
  }

  function viewJobItems(main, ent) {
    let page = 1; const pageSize = 20;
    const rows = all(ent).flatMap((job) => listedJobItems(ent, job).map((part) => ({ job, part })));
    main.innerHTML = `<div class="page-head"><div><h1>Job Items</h1></div></div>
      <div class="card"><div class="toolbar"><input class="search" type="search" id="q" placeholder="Search job items…" aria-label="Search job items"></div>
      <div id="rows"></div></div>`;
    const draw = () => {
      const term = $('#q').value.trim().toLowerCase();
      const found = rows.filter(({ job, part }) => [job.no, job.customer, part, job.status].join(' ').toLowerCase().includes(term));
      page = Math.min(page, Math.max(1, Math.ceil(found.length / pageSize)));
      const pageRows = found.slice((page - 1) * pageSize, page * pageSize);
      $('#rows').innerHTML = found.length ? `<div class="tbl-wrap"><table class="cards">
        <thead><tr><th>Job No.</th><th>Customer</th><th>Particular</th><th>Job Status</th><th class="acts">Actions</th></tr></thead>
        <tbody>${pageRows.map(({ job, part }) => `<tr><td class="no" data-label="Job No.">${esc(job.no)}</td>
          <td data-label="Customer">${esc(job.customer)}</td><td data-label="Particular">${esc(part)}</td>
          <td data-label="Job Status">${badge(job.status)}</td>${actionsCell(ent, job.id, job.no, { noDel: true })}</tr>`).join('')}</tbody>
        </table></div>${paginationHtml(found.length, page, pageSize)}` : `<div class="empty"><h3>${rows.length ? 'No matches' : 'No job items yet'}</h3><p>${rows.length ? 'Try another search.' : 'Add items to a job to see them here.'}</p></div>`;
    };
    $('#rows').addEventListener('click', (e) => { const btn = e.target.closest('[data-page]'); if (!btn || btn.disabled) return; page = Number(btn.dataset.page); draw(); });
    $('#q').addEventListener('input', () => { page = 1; draw(); });
    draw();
  }

  const COMMON_JOB_TYPES = { Service: 'serviceJobs', Trading: 'counterSales', Rental: 'rentalJobs' };
  const COMMON_JOB_VIEWS = {
    jobs: { one: 'Job', columns: [['job', 'Job No.'], ['lead', 'Lead No.'], ['date', 'Date'], ['customer', 'Customer'], ['branch', 'Branch'], ['detail', 'Job Details']] },
    subtasks: { columns: [['job', 'Job No.'], ['customer', 'Customer'], ['detail', 'Particular'], ['assignee', 'Assignee'], ['date', 'Assigned Date'], ['completed', 'Complete Date'], ['remarks', 'Remarks'], ['photos', 'Photos (max 5)']] },
    challans: { one: 'Delivery Challan', columns: [['document', 'Challan No.'], ['job', 'Job No.'], ['date', 'Date'], ['customer', 'Customer'], ['detail', 'Delivery Items']] },
    invoices: { one: 'Invoice', columns: [['document', 'Invoice No.'], ['job', 'Job No.'], ['date', 'Date'], ['customer', 'Customer'], ['amount', 'Amount']] },
  };

  function commonJobDocumentType(record, view, linkedType) {
    const source = view === 'challans' ? record.type : record.source;
    if (source === 'Parts') return 'Service';
    return source || linkedType || 'Service';
  }

  function commonJobRows(view) {
    const jobs = Object.entries(COMMON_JOB_TYPES).flatMap(([type, ent]) =>
      all(ent).map((rec) => ({
        type, ent, rec, job: rec.no, lead: rec.leadNo, customer: rec.customer, branch: rec.branch,
        date: rec.date || rec.startDate, status: rec.status,
        detail: rec.dgUnit || rec.items,
      })));
    if (view === 'jobs') return jobs;
    if (view === 'subtasks') return jobs.flatMap((job) => {
      if (job.ent !== 'serviceJobs') return listedJobItems(job.ent, job.rec).map((detail) => ({ ...job, detail, date: '' }));
      return parseSubs(job.rec.subtasks).map((item, itemIndex) => ({
        ...job, detail: item.task, assignee: item.assignee, itemIndex,
        date: item.assigned, completed: item.completed, remarks: item.remarks,
        photos: item.photos || [], status: subStatus(item),
      }));
    });
    return all(view).map((rec) => {
      const linked = jobs.find((job) => matchesNo(rec.jobNo, job.job));
      const type = commonJobDocumentType(rec, view, linked?.type);
      const items = view === 'challans' ? parseLines(rec.lines).map((line) =>
        [line.item, line.qty ? `× ${line.qty}` : '', line.unit].filter(Boolean).join(' ')) : [];
      return {
        ent: view, rec, type, document: rec.no, job: linked?.job || rec.jobNo,
        customer: rec.customer || linked?.customer, date: rec.date, status: rec.status,
        detail: items.join('\n') || rec.items,
        amount: rec.billAmount !== '' && rec.billAmount != null ? inr(rec.billAmount)
          : rec.taxable !== '' && rec.taxable != null ? inr(Number(rec.taxable) * (1 + (Number(rec.gstRate) || 0) / 100)) : '',
      };
    }).filter((row) => Object.hasOwn(COMMON_JOB_TYPES, row.type));
  }

  function commonJobCell(row, key) {
    if (key === 'status') return badge(row.status);
    if (row.itemIndex != null) {
      if (billedTask(typeof row.job === 'string' ? row.job : row.job?.no, row)) {
        if (key === 'photos') return billedPhotoThumbs(row.photos || []);
        if (key === 'completed') return esc(fmtDate(row.completed));
        if (key === 'qty') return esc(taskQty(row));
        return esc(row[key] ?? '—');
      }
      if (key === 'completed') return `<input class="job-item-date" type="date" data-job-item-field="completed" value="${esc(row.completed || '')}" aria-label="Complete Date">`;
      if (key === 'qty') return `<input class="job-item-qty" type="number" min="0" step="any" data-job-item-field="qty" value="${esc(taskQty(row))}" aria-label="Qty">`;
      if (key === 'rate') return `<input class="job-item-rate" type="number" min="0" step="any" data-job-item-field="rate" value="${esc(row.rate || '')}" aria-label="Rate">`;
      if (key === 'remarks') return `<textarea class="job-item-remarks" rows="1" data-job-item-field="remarks" aria-label="Remarks">${esc(row.remarks || '')}</textarea>`;
      if (key === 'photos') return jobItemPhotoEditor(row.photos);
    }
    return esc(['date', 'completed'].includes(key) ? fmtDate(row[key]) : row[key] || '—') || '—';
  }

  function serviceItemForRow(row) {
    const job = all('serviceJobs').find((record) => record.id === row.rec.id);
    const items = parseSubs(job?.subtasks);
    const item = items[row.itemIndex];
    if (!item || item.task !== row.detail || item.assignee !== row.assignee || item.assigned !== row.date) return null;
    return { job, items, item };
  }

  function saveInlineJobItem(row, patch, tr) {
    const current = serviceItemForRow(row);
    if (!current) { toast('This job item changed. Reopen Job Items and try again.'); return; }
    if (billedTask(current.job.no, current.item)) { toast('This task has been invoiced and cannot be edited.'); return; }
    Object.assign(current.item, patch);
    current.item.amount = taskAmount(current.item);
    setField('serviceJobs', current.job.id, 'subtasks', JSON.stringify(current.items));
    Object.assign(row, patch, { amount: current.item.amount, status: subStatus(current.item) });
    const amountCell = tr.querySelector('[data-label="Amount"]'); if (amountCell) amountCell.textContent = taskAmount(row).toFixed(2);
    if (patch.photos && tr.isConnected) setRowPhotos(tr.querySelector('.s-photo-cell'), patch.photos);
    const statusCell = tr.querySelector('[data-label="Status"]');
    if (statusCell) statusCell.innerHTML = badge(row.status);
    tr.classList.toggle('task-completed', row.status === 'Completed');
    tr.classList.toggle('task-pending', row.status !== 'Completed');
  }

  const jobItemFilterStatus = (row) => ['Completed', 'Closed', 'Returned'].includes(row.status) ? 'Completed' : 'Pending';

  function wireJobItemEditors(table, rows, onStatusChange, options = {}) {
    const rowFor = (target) => {
      const tr = target.closest('[data-job-item-row]');
      return tr ? { tr, row: rows[Number(tr.dataset.jobItemRow)] } : {};
    };

    let refreshUpdateButton;
    if (options.explicitUpdate) {
      refreshUpdateButton = (tr) => {
        const actions = table.querySelector('[data-pending-actions]');
        if (actions) actions.hidden = ![...table.querySelectorAll('[data-job-item-field="completed"]')].some((date) => date.value);
        const amount = tr.querySelector('[data-label="Amount"]');
        const rate = tr.querySelector('[data-job-item-field="rate"]');
        const qty = tr.querySelector('[data-job-item-field="qty"]');
        if (amount && rate && qty) amount.textContent = ((Number(rate.value) || 0) * (Number(qty.value) || 0)).toFixed(2);
      };
      table.addEventListener('input', (event) => { const { tr } = rowFor(event.target); if (tr) refreshUpdateButton(tr); });
      table.addEventListener('click', (event) => {
        if (!event.target.closest('[data-update-pending-task]')) return;
        const selected = [...table.querySelectorAll('[data-job-item-row]')].map((tr) => ({ tr, row: rows[Number(tr.dataset.jobItemRow)], date: tr.querySelector('[data-job-item-field="completed"]'), rate: tr.querySelector('[data-job-item-field="rate"]'), qty: tr.querySelector('[data-job-item-field="qty"]'), remarks: tr.querySelector('[data-job-item-field="remarks"]') })).filter(({ date }) => date?.value);
        if (!selected.length || selected.some(({ date }) => !date.checkValidity())) return toast('Enter a valid completion date');
        if (selected.some(({ rate, qty }) => (rate && !rate.checkValidity()) || (qty && !qty.checkValidity()))) return toast('Enter a valid rate and quantity');
        if (selected.some(({ row }) => !serviceItemForRow(row))) return toast('A job item changed. Reopen Pending Tasks and try again.');
        if (selected.some(({ row }) => billedTask(row.job?.no, row))) return toast('An invoiced task cannot be edited.');
        selected.forEach(({ tr, row, date, rate, qty, remarks }) => saveInlineJobItem(row, { completed: date.value, rate: rate?.value.trim() || '', qty: qty?.value.trim() || '', remarks: remarks?.value.trim() || '' }, tr));
        toast(selected.length === 1 ? 'Task updated' : 'Tasks updated');
        onStatusChange();
      });
    }
    table.addEventListener('change', async (event) => {
      const field = event.target;
      const { tr, row } = rowFor(field);
      if (!row) return;
      if (options.explicitUpdate && field.dataset.jobItemField) {
        if (field.dataset.jobItemField === 'completed') refreshUpdateButton(tr);
        return;
      }
      if (billedTask(typeof row.job === 'string' ? row.job : row.job?.no, row)) { toast('This task has been invoiced and cannot be edited.'); return; }
      if (field.dataset.jobItemField === 'completed') {
        if (field.validity.valid) {
          const previous = jobItemFilterStatus(row);
          saveInlineJobItem(row, { completed: field.value }, tr);
          if (jobItemFilterStatus(row) !== previous) onStatusChange();
        }
      } else if (field.dataset.jobItemField === 'rate') {
        saveInlineJobItem(row, { rate: field.value.trim() }, tr);
      } else if (field.dataset.jobItemField === 'qty') {
        if (field.validity.valid) saveInlineJobItem(row, { qty: field.value.trim() }, tr);
      } else if (field.dataset.jobItemField === 'remarks') {
        saveInlineJobItem(row, { remarks: field.value.trim() }, tr);
      } else if (field.matches('.s-file')) {
        const picked = [...field.files];
        const current = serviceItemForRow(row);
        if (!current || !picked.length) return;
        const room = Math.max(0, MAX_PHOTOS - (current.item.photos || []).length);
        if (picked.length > room) toast(`Maximum ${MAX_PHOTOS} photos per job item`);
        field.disabled = true;
        try {
          const photos = (await Promise.all(picked.slice(0, room).map(shrinkPhoto))).filter(Boolean);
          const latest = serviceItemForRow(row)?.item.photos || [];
          if (photos.length && latest.length < MAX_PHOTOS) {
            const visibleRow = table.querySelector(`[data-job-item-row="${tr.dataset.jobItemRow}"]`) || tr;
            saveInlineJobItem(row, { photos: latest.concat(photos).slice(0, MAX_PHOTOS) }, visibleRow);
          } else if (room && !photos.length) {
            toast('No photos could be read');
          }
        } finally {
          field.value = '';
          field.disabled = false;
        }
      }
    });

    table.addEventListener('click', (event) => {
      const photo = event.target.closest('[data-photo],[data-photodel]');
      if (!photo) return;
      const { tr, row } = rowFor(photo);
      if (!row) return;
      const photos = serviceItemForRow(row)?.item.photos || [];
      if (photo.hasAttribute('data-photo')) {
        const src = photos[Number(photo.dataset.photo)];
        if (src) viewPhoto(src);
      } else {
        const index = Number(photo.dataset.photodel);
        if (photos[index]) saveInlineJobItem(row, { photos: photos.filter((_, i) => i !== index) }, tr);
      }
    });
  }

  function viewCommonJobs(main, item) {
    const types = Object.keys(COMMON_JOB_TYPES);
    if (item.id === 'dashboard') {
      const label = { jobs: 'Jobs', subtasks: 'Job Items', challans: 'Material', invoices: 'Invoices' };
      main.innerHTML = `<div class="page-head"><h1>Jobs Dashboard</h1></div>
        <div class="mgrid">${Object.keys(COMMON_JOB_VIEWS).map((id) => {
          const count = commonJobRows(id).length;
          return `<a class="kpi" href="#/jobs/${id}"><span class="kpi-n">${count}</span><span class="kpi-l">${label[id]}</span></a>`;
        }).join('')}</div>`;
    } else {
      const config = COMMON_JOB_VIEWS[item.id];
      const rows = commonJobRows(item.id)
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      const isJobItems = item.id === 'subtasks';
      const statuses = ['Pending', 'Completed', 'All'];
      let selectedStatus = 'All'; let page = 1; const pageSize = 20;
      rows.forEach((row, index) => { row.inlineIndex = index; });
      const searchColumns = [...config.columns, ['status', 'Status']];
      const columns = searchColumns.filter(([key]) => !isJobItems || key !== 'assignee');
      main.innerHTML = `<div class="page-head"><div><h1>${item.label}</h1></div>
        ${item.id === 'jobs' ? '<button type="button" class="btn btn-dark" data-act="new" data-ent="serviceJobs">+ New Job</button>' : config.one ? `<select class="search" id="common-job-new" aria-label="New ${config.one}"><option value="">+ New ${config.one}</option>
        ${types.map((type) => `<option>${type}</option>`).join('')}</select>` : ''}</div>
        <div class="card${isJobItems ? ' job-items-card' : ''}"><div class="toolbar"><input class="search" type="search" id="common-job-search" placeholder="Search ${item.label.toLowerCase()}…" aria-label="Search ${item.label}">
        ${isJobItems ? `<div class="chips" role="group" aria-label="Job item status">${statuses.map((status) => `<button type="button" class="chip${status === 'All' ? ' on' : ''}" data-job-item-status="${status}" aria-pressed="${status === 'All'}">${status}</button>`).join('')}</div>` : ''}</div><div id="rows"></div></div>`;
      const search = $('#common-job-search');
      const table = $('#rows');
      const draw = () => {
        const query = search.value.trim().toLowerCase();
        const found = rows.filter((row) => (selectedStatus === 'All' || jobItemFilterStatus(row) === selectedStatus)
          && searchColumns.some(([key]) => String(row[key] || '').toLowerCase().includes(query)));
        page = Math.min(page, Math.max(1, Math.ceil(found.length / pageSize)));
        const pageRows = found.slice((page - 1) * pageSize, page * pageSize);
        const renderRow = (row) => `<tr${row.itemIndex == null ? '' : ` data-job-item-row="${row.inlineIndex}"`}>${columns.map(([key, label]) => `<td data-label="${label}">
          ${commonJobCell(row, key)}</td>`).join('')}
          ${actionsCell(row.ent, row.rec.id, row.rec.no, { noDel: isJobItems })}</tr>`;
        const groups = new Map();
        if (isJobItems) pageRows.forEach((row) => {
          const assignee = String(row.assignee || '').trim();
          if (!groups.has(assignee)) groups.set(assignee, []);
          groups.get(assignee).push(row);
        });
        const body = isJobItems ? [...groups].sort(([a], [b]) => a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0)
          .map(([assignee, items]) => `<tbody><tr class="job-assignee-group"><th scope="rowgroup" colspan="${columns.length + 1}">${esc(assignee || 'Unassigned')} <span class="job-assignee-count">${items.length} ${items.length === 1 ? 'item' : 'items'}</span></th></tr>${items.map(renderRow).join('')}</tbody>`).join('')
          : `<tbody>${pageRows.map(renderRow).join('')}</tbody>`;
        table.innerHTML = found.length ? `<div class="tbl-wrap"><table class="cards${item.id === 'subtasks' ? ' job-items-table' : ''}">
          <thead><tr>${columns.map(([, label]) => `<th scope="col">${label}</th>`).join('')}<th scope="col" class="acts">Actions</th></tr></thead>
          ${body}</table></div>${paginationHtml(found.length, page, pageSize)}`
          : `<div class="empty"><h3>${query ? 'No matches' : 'No records yet'}</h3></div>`;
        if (item.id === 'subtasks') requestAnimationFrame(() => growAll(table));
      };
      table.addEventListener('click', (event) => { const btn = event.target.closest('[data-page]'); if (!btn || btn.disabled) return; page = Number(btn.dataset.page); draw(); });
      if (isJobItems) {
        const buttons = main.querySelectorAll('[data-job-item-status]');
        buttons.forEach((button) => button.addEventListener('click', () => {
          selectedStatus = button.dataset.jobItemStatus; page = 1;
          buttons.forEach((tab) => {
            const active = tab === button;
            tab.classList.toggle('on', active);
            tab.setAttribute('aria-pressed', String(active));
          });
          draw();
        }));
        wireJobItemEditors(table, rows, () => { if (selectedStatus !== 'All') draw(); });
        table.addEventListener('input', onGrow);
      }
      search.addEventListener('input', () => { page = 1; draw(); });
      draw();
      $('#common-job-new')?.addEventListener('change', (event) => {
        const type = event.target.value;
        if (!types.includes(type)) return;
        event.target.value = '';
        if (item.id === 'challans') openForm('challans', null, { type });
        else openForm('invoices', null, { source: type });
      });
    }
  }

  function viewMasters() {
    const items = M.masters.menu.filter((x) => x.entity || x.view === 'orgSettings');
    return `<div class="page-head"><div><h1>Masters</h1><p class="sub">Setup data used across Service, Trading, Rental and AMC.</p></div></div>
      <div class="mgrid">${items.map((x) => `<a class="kpi" href="#/masters/${x.id}"><span class="kpi-n">${x.entity ? all(x.entity).length : '⚙'}</span><span class="kpi-l">${esc(x.label)}</span></a>`).join('')}</div>`;
  }

  async function viewOrgSettings(main) {
    main.innerHTML = `<div class="page-head"><div><h1>Settings</h1></div></div>
      <form id="org-settings-form" class="authcard org-settings-form">
        <div class="org-settings-row"><label for="org-name">Org Name *</label><div class="org-settings-control"><input id="org-name" name="name" maxlength="120" required placeholder="Organization name"></div></div>
        <div class="org-settings-row"><label for="org-address">Address</label><div class="org-settings-control"><textarea id="org-address" name="address" rows="3" maxlength="1000" placeholder="Address printed on invoices"></textarea></div></div>
        <div class="org-settings-row"><label for="org-logo">Logo</label><div class="org-settings-control"><input id="org-logo" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><small>JPG, PNG, WEBP or GIF, up to 2 MB</small><div id="org-logo-preview"></div></div></div>
        <p id="org-settings-message" role="status" class="muted"></p>
        <button class="btn btn-primary" type="submit">Save</button>
      </form>`;
    const form = $('#org-settings-form', main), msg = $('#org-settings-message', main);
    const preview = (url) => { $('#org-logo-preview', main).innerHTML = url ? `<img src="${esc(url)}" alt="Organization logo" style="max-width:180px;max-height:100px;object-fit:contain;margin:12px 0">` : ''; };
    let logo = '';
    try {
      const data = await api('org_settings');
      if (!form.isConnected) return;
      form.elements.name.value = data.name || '';
      form.elements.address.value = data.address || '';
      logo = data.logo || ''; preview(logo);
    } catch (e) { if (form.isConnected) msg.textContent = e.message; }
    $('#org-logo', main).addEventListener('change', (e) => {
      const file = e.target.files[0]; if (!file) return;
      if (file.size > 2 * 1024 * 1024) { msg.textContent = 'Logo must be 2 MB or smaller.'; e.target.value = ''; return; }
      if (!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)) { msg.textContent = 'Choose a JPG, PNG, WEBP or GIF image.'; e.target.value = ''; return; }
      msg.textContent = ''; preview(URL.createObjectURL(file));
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const button = form.querySelector('button[type=submit]');
      button.disabled = true; msg.textContent = 'Saving…';
      try {
        const file = $('#org-logo', main).files[0];
        if (file) { const fd = new FormData(); fd.append('file', file); logo = (await api('upload', null, fd)).url; }
        const data = await api('org_settings', { name: form.elements.name.value.trim(), address: form.elements.address.value.trim(), logo });
        logo = data.logo || ''; preview(logo); $('#org-logo', main).value = '';
        msg.textContent = 'Settings saved.';
      } catch (err) { msg.textContent = 'Could not save: ' + err.message; }
      finally { button.disabled = false; }
    });
  }

  const amcToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const amcDateLabel = (value) => fmtDate(value).replaceAll('-', '/');
  let amcMonth = '';
  let amcDay = '';
  let amcDayPicked = false;

  function suggestedAmcDate(start, period) {
    const days = Number(period);
    if (!start || !Number.isSafeInteger(days) || days < 1) return '';
    const date = new Date(start + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    if (Number.isNaN(date.getTime()) || date.getUTCFullYear() > 9999) return '';
    return date.toISOString().slice(0, 10);
  }

  function amcCompletionPatch(rec, scheduledDate, completedDate, updatedBy) {
    const history = parseLines(rec.completedVisits);
    if (!scheduledDate || rec.status === 'Inactive' || rec.nextDate !== scheduledDate ||
        history.some((visit) => visit.scheduledDate === scheduledDate)) return null;
    history.push({ scheduledDate, completedDate, updatedBy });
    return {
      completedVisits: JSON.stringify(history),
      nextDate: suggestedAmcDate(scheduledDate, rec.periodDays),
    };
  }

  function amcUndoPatch(rec, scheduledDate) {
    const history = parseLines(rec.completedVisits);
    if (!scheduledDate || history.at(-1)?.scheduledDate !== scheduledDate) return null;
    history.pop();
    return { completedVisits: JSON.stringify(history), nextDate: scheduledDate };
  }

  function undoAmcCompletion(rec, scheduledDate) {
    const patch = amcUndoPatch(rec, scheduledDate);
    if (!patch || !window.confirm(`Undo completion and restore ${amcDateLabel(scheduledDate)} as the Next AMC Date?`)) return false;
    update('amcContracts', rec.id, patch);
    toast('AMC completion undone');
    return true;
  }

  function viewAmcCalendar(main) {
    const now = amcToday();
    amcMonth ||= now.slice(0, 7);
    amcDay ||= now;
    const first = new Date(amcMonth + '-01T00:00:00Z');
    const dayCount = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    const offset = (first.getUTCDay() + 6) % 7;
    const weeks = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const title = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
    const active = all('amcContracts').filter((rec) => rec.status !== 'Inactive');
    const entriesByDate = new Map();
    const addEntry = (date, rec, completedDate, updatedBy, canUndo = false) => {
      if (!date) return;
      if (!entriesByDate.has(date)) entriesByDate.set(date, []);
      entriesByDate.get(date).push({ rec, completedDate, updatedBy, canUndo });
    };
    all('amcContracts').forEach((rec) => {
      if (rec.status !== 'Inactive') addEntry(rec.nextDate, rec);
      const history = parseLines(rec.completedVisits);
      history.forEach((visit, index) => addEntry(visit.scheduledDate, rec, visit.completedDate, visit.updatedBy, index === history.length - 1));
    });
    const entry = (rec, day = rec.nextDate, completedDate, updatedBy, canUndo) => `<div class="amc-event">
      <button type="button" class="amc-entry ${completedDate ? 'amc-completed' : day && day < now ? 'amc-overdue' : 'amc-scheduled'}" data-amc-id="${esc(rec.id)}" aria-expanded="false">${completedDate ? '✓ ' : ''}${esc(rec.customer)}${rec.kva ? ` · ${esc(rec.kva)} kVA` : ''}</button>
      <div class="amc-popup">
        <strong>${esc(rec.customer)}</strong>
        ${day ? `<div>Scheduled ${amcDateLabel(day)}</div>` : ''}
        ${rec.branch ? `<div>Branch ${esc(rec.branch)}</div>` : ''}
        ${rec.phone ? `<div>Mobile ${esc(rec.phone)}</div>` : ''}
        ${rec.address ? `<div>${esc(rec.address)}</div>` : ''}
        ${[rec.make, rec.modelNo, rec.engineSerial, rec.kva ? rec.kva + ' kVA' : ''].some(Boolean) ? `<div>${[rec.make, rec.modelNo, rec.engineSerial, rec.kva ? rec.kva + ' kVA' : ''].filter(Boolean).map(esc).join(' · ')}</div>` : ''}
        ${day ? `<label class="amc-complete"><input type="checkbox" data-amc-complete="${esc(rec.id)}" data-amc-scheduled="${esc(day)}"${completedDate ? ` checked${canUndo ? '' : ' disabled'}` : ''}>
          ${completedDate ? (canUndo ? 'Completed · Untick to undo' : 'Completed') : 'Mark complete'}</label>
          ${completedDate ? `<div>Last Update Date: ${amcDateLabel(completedDate)}</div><div>Updated By: ${esc(updatedBy || '—')}</div>` : ''}` : '<div class="muted">Set a date in AMC Master.</div>'}
      </div></div>`;
    const dayEntries = (day) => (entriesByDate.get(day) || []).map(({ rec, completedDate, updatedBy, canUndo }) => entry(rec, day, completedDate, updatedBy, canUndo));
    const summaries = (heading, records, empty) => `<section class="card amc-summary"><h2>${heading}</h2>
      ${records.length ? records.map((rec) => `<div class="amc-summary-row">${entry(rec)}${rec.nextDate ? `<time datetime="${esc(rec.nextDate)}">${amcDateLabel(rec.nextDate)}</time>` : ''}</div>`).join('') : `<p class="muted">${empty}</p>`}</section>`;
    const boxes = Array.from({ length: Math.ceil((offset + dayCount) / 7) * 7 }, (_, i) => {
      const number = i - offset + 1;
      if (number < 1 || number > dayCount) return '<div class="amc-day amc-blank" aria-hidden="true"></div>';
      const day = `${amcMonth}-${String(number).padStart(2, '0')}`;
      const records = dayEntries(day);
      const selected = amcDayPicked && day === amcDay;
      return `<div class="amc-day${selected ? ' amc-selected' : ''}">
        <button type="button" class="amc-day-button" data-amc-day="${day}" aria-label="${amcDateLabel(day)}${records.length ? `, ${records.length} AMC` : ''}" aria-pressed="${selected}">${number}</button>
        ${records.length ? `<span class="amc-day-count" aria-hidden="true">${records.length}</span>` : ''}
        <div class="amc-day-entries">${records.join('')}</div></div>`;
    }).join('');
    const overdue = active.filter((rec) => rec.nextDate && rec.nextDate < now).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
    main.innerHTML = `<div class="page-head"><div><h1>AMC Calendar</h1></div>
      <button type="button" class="btn btn-dark" data-amc-add>+ Add AMC</button></div>
      <section class="card amc-calendar"><div class="amc-toolbar">
        <h2>${title}</h2><div class="amc-controls">
        <button type="button" class="btn btn-sm" data-amc-move="-1" aria-label="Previous month">‹</button>
        <button type="button" class="btn btn-sm" data-amc-move="1" aria-label="Next month">›</button></div></div>
        <div class="amc-legend" aria-label="Visit status">
          <span class="amc-scheduled">Scheduled</span><span class="amc-overdue">Overdue</span><span class="amc-completed">Completed</span>
        </div>
        <div class="amc-grid">${weeks.map((day) => `<div class="amc-weekday">${day}</div>`).join('')}${boxes}</div></section>
      <div class="amc-selected-summary"><section class="card amc-summary"><h2>${amcDateLabel(amcDay)}</h2>
        ${dayEntries(amcDay).join('') || '<p class="muted">No AMC scheduled on this date.</p>'}</section></div>
      ${summaries('Overdue', overdue, 'No overdue AMCs.')}
      ${summaries('Unscheduled', active.filter((rec) => !rec.nextDate), 'No unscheduled AMCs.')}`;
    main.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-amc-add')) {
        const seed = amcDayPicked ? { nextDate: amcDay, startDate: amcDay < now ? amcDay : now } : {};
        return openForm('amcContracts', null, seed);
      }
      if (button.dataset.amcId) {
        const eventCard = button.closest('.amc-event');
        const open = !eventCard.classList.contains('amc-open');
        main.querySelectorAll('.amc-open').forEach((el) => {
          el.classList.remove('amc-open');
          el.querySelector('.amc-entry').setAttribute('aria-expanded', 'false');
        });
        eventCard.classList.toggle('amc-open', open);
        button.setAttribute('aria-expanded', String(open));
        return;
      }
      if (button.dataset.amcDay) {
        amcDay = button.dataset.amcDay;
        amcDayPicked = true;
      } else if (button.dataset.amcMove) {
        const move = Number(button.dataset.amcMove);
        first.setUTCMonth(first.getUTCMonth() + move);
        amcMonth = first.toISOString().slice(0, 7);
        amcDay = amcMonth === now.slice(0, 7) ? now : amcMonth + '-01';
        amcDayPicked = false;
      } else return;
      viewAmcCalendar(main);
      const selector = button.dataset.amcDay ? `[data-amc-day="${amcDay}"]` : `[data-amc-move="${button.dataset.amcMove}"]`;
      main.querySelector(selector)?.focus();
    };
    main.onchange = (event) => {
      const checkbox = event.target.closest('[data-amc-complete]');
      if (!checkbox) return;
      const rec = all('amcContracts').find((row) => row.id === checkbox.dataset.amcComplete);
      if (!rec) return;
      const scheduledDate = checkbox.dataset.amcScheduled;
      if (checkbox.checked) {
        const patch = amcCompletionPatch(rec, scheduledDate, amcToday(), ME?.name || ME?.username || '');
        if (!patch) { checkbox.checked = false; return; }
        update('amcContracts', rec.id, patch);
        toast(patch.nextDate ? `AMC completed · Next visit ${amcDateLabel(patch.nextDate)}` : 'AMC completed');
      } else if (!undoAmcCompletion(rec, scheduledDate)) {
        checkbox.checked = true;
        return;
      }
      viewAmcCalendar(main);
      main.querySelector(`[data-amc-day="${amcDay}"]`)?.focus();
    };
  }

  function serviceBranch(ent, record) {
    if (record?.branch) return String(record.branch).split(' — ')[0].trim();
    if (record?.job?.branch) return String(record.job.branch).split(' — ')[0].trim();
    if (['challans', 'invoices', 'fsr'].includes(ent) && record?.jobNo) return byNoPrefix('serviceJobs', record.jobNo)?.branch || '';
    return '';
  }

  function viewList(main, mod, item, q) {
    const ent = item.entity; const cfg = E[ent];
    const statusKey = cfg.statusKey || 'status'; const sf = fieldOf(ent, statusKey);
    let base = listRecords(item);
    if (mod === 'trading' && item.id === 'dispatch') base = base.flatMap((order) => tradingDispatchEntries(order).map((entry, index) => ({ ...order, date: entry.date || order.date, dispatchEntry: entry, dispatchBatch: index + 1 })));
    if (item.sort) base = base.slice().sort((a, b) => String(a[item.sort] || '9').localeCompare(String(b[item.sort] || '9')));
    const opts = sf && !cfg.noChips && !item.noChips ? (sf.o || []).filter((s) => !(mod === 'trading' && item.id === 'jobs' && s === 'Closed') && (!item.filter || !item.filter[statusKey] || [].concat(item.filter[statusKey]).includes(s))) : [];
    let active = q.get('status') || ''; let term = ''; let selectedBranch = ''; let selectedCustomer = ''; let selectedSource = ''; let selectedGroup = ''; let dateFrom = ''; let dateTo = ''; let page = 1; const pageSize = 20;
    const tradingOrderInvoiceFilters = mod === 'trading' && item.id === 'jobs' && ent === 'counterSales';
    const serviceInvoiceFilters = mod === 'service' && item.id === 'invoices' && ent === 'invoices';
    const serviceInvoiceCustomers = [...new Set(base.map((invoice) => invoice.customer).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    let invoiceStatusFilter = 'All';
    const pendingInvoiceOrders = tradingOrderInvoiceFilters ? new Set(tradingPendingInvoiceItems().map((row) => row.order.id)) : new Set();
    const invoicedOrderIds = tradingOrderInvoiceFilters ? new Set(base.filter((order) => !pendingInvoiceOrders.has(order.id) && !orderHasPendingDispatch(order) && all('invoices').some((invoice) => invoice.source === 'Trading' && invoice.status !== 'Cancelled' && matchesNo(invoice.jobNo, order.no))).map((order) => order.id)) : new Set();
    const matchesOrderChip = (record, value) => !value || (tradingOrderInvoiceFilters && value === '__pending_invoice' ? pendingInvoiceOrders.has(record.id) : tradingOrderInvoiceFilters && value === '__invoiced' ? invoicedOrderIds.has(record.id) : record[statusKey] === value && !(tradingOrderInvoiceFilters && value === 'Dispatched' && invoicedOrderIds.has(record.id)));
    const listTitle = item.title || item.label;
    let cols = (ent === 'users' && ME?.role === 'admin'
      ? [...(item.cols || cfg.cols), 'loginId', 'passwordStatus'] : (item.cols || cfg.cols))
      .filter((k) => (mod !== 'trading' || ent !== 'leads' || k !== 'jobNo') && (mod !== 'service' || ent !== 'leads' || item.id !== 'pending-visit' || k !== 'status') && (mod !== 'rental' || ent !== 'leads' || k !== 'jobNo'));
    if (mod === 'service' && !cols.includes('branch')) {
      const insertAt = cols.indexOf('customer');
      cols.splice(insertAt >= 0 ? insertAt + 1 : 1, 0, 'branch');
    }
    const branchOptions = ['service', 'trading', 'rental'].includes(mod) ? [...new Set([
      ...all('branches').map((branch) => branch.name),
      ...base.map((record) => mod === 'service' ? serviceBranch(ent, record) : record.branch),
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b)) : [];
    const tradingLeadFor = (record) => all('leads').find((lead) => lead.type === 'Trading' && (record?.leadNo === lead.no || String(record?.leadNo || '').startsWith(String(lead.no || '') + ' '))) || null;
    const tradingSource = (record) => String(mod === 'rental' ? (record?.type === 'Rental' ? record.source || '' : rentalLeadForNo(record?.jobNo)?.source || '') : (record?.source || tradingLeadFor(record)?.source || ''));
    const tradingCustomers = [...new Set([...base.map((record) => record.customer), ...(mod === 'trading' ? all('leads').filter((lead) => lead.type === 'Trading').map((lead) => lead.customer) : [])].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const tradingSources = [...new Set([...base.map(tradingSource), ...(mod === 'trading' ? all('leads').filter((lead) => lead.type === 'Trading').map((lead) => lead.source) : [])].filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const itemRows = item.dispatchLevel ? base.flatMap((order) => {
      const orderedLines = parseLines(order.items);
      const savedDispatchItems = orderDispatchItems(order);
      if (item.dispatchLevel === 'pending') return orderedLines.map((line, index) => {
        const dispatchedQty = orderDispatchQty(order, index, line);
        const remainingQty = Math.max(0, (Number(line.qty) || 0) - dispatchedQty);
        return remainingQty > 0 ? { ...order, dispatchItem: line.item || '—', orderedQty: Number(line.qty) || 0, dispatchedQty, remainingQty, dispatchRemarks: savedDispatchItems.find((entry) => entry.lineIndex === index)?.remark || '' } : null;
      }).filter(Boolean);
      const historyRows = orderDispatchHistory(order).flatMap((entry, batchIndex) => parseLines(entry.items).map((line) => {
        const source = orderedLines[line.lineIndex] || orderedLines.find((item) => item.item === line.item && (item.unit || '') === (line.unit || '')) || {};
        const orderedQty = Number(source.qty) || 0;
        const dispatchedQty = Number(line.dispatchQty ?? line.qty) || 0;
        return { ...order, date: entry.date || order.dispatchDate || order.date, dispatchBy: entry.dispatchBy || order.dispatchBy || '', dispatchBatch: batchIndex + 1, dispatchItem: line.item || source.item || '—', orderedQty, dispatchedQty, remainingQty: Math.max(0, orderedQty - dispatchedQty), dispatchRemarks: line.remark || line.remarks || '', status: 'Dispatched' };
      }));
      if (historyRows.length) return historyRows;
      return savedDispatchItems.filter((line) => Number(line.dispatchQty) > 0).map((line) => {
        const source = orderedLines[line.lineIndex] || orderedLines.find((item) => item.item === line.item && (item.unit || '') === (line.unit || '')) || {};
        const orderedQty = Number(source.qty) || 0;
        const dispatchedQty = Number(line.dispatchQty) || 0;
        return { ...order, dispatchItem: line.item || source.item || '—', orderedQty, dispatchedQty, remainingQty: Math.max(0, orderedQty - dispatchedQty), dispatchRemarks: line.remark || '' };
      });
    }) : item.itemLevel ? base.flatMap((challan) => { const lines = parseLines(challan.lines); return (lines.length ? lines : [{ item: challan.items || '—', qty: '', unit: '', remarks: '' }]).map((line) => ({ ...challan, itemName: line.item || '—', itemQty: line.qty || '', itemUnit: line.unit || '', itemRemarks: line.remarks || '' })); }) : null;
    main.innerHTML = `<div class="page-head"><div><h1>${esc(listTitle)}</h1></div>
      ${item.noAdd ? '' : `<button class="btn btn-dark" type="button" data-act="new" data-ent="${ent}" data-title="${esc(item.newLabel || cfg.one)}">${(item.newLabel || cfg.one).startsWith("New ") ? esc(item.newLabel || cfg.one) : "New " + esc(item.newLabel || cfg.one)}</button>`}</div>
      <div class="card"><div class="toolbar"><label style="display:contents"><span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Search</span><input class="search" type="search" placeholder="Search ${esc(item.label.toLowerCase())}…" id="q"></label>
      ${mod === 'service' ? `<select class="search" id="branch-filter" aria-label="Filter by branch"><option value="">All branches</option>${branchOptions.map((branch) => `<option>${esc(branch)}</option>`).join('')}</select>` : ''}
      ${opts.length ? `<div class="chips" role="group" aria-label="Filter by ${esc(sf.l)}"><button type="button" class="chip" data-s="">All<b>${base.length}</b></button>${opts.map((s) => `<button type="button" class="chip" data-s="${esc(s)}">${esc(tradingOrderInvoiceFilters && s === 'Open' ? 'Pending Dispatch' : s)}<b>${base.filter((r) => matchesOrderChip(r, s)).length}</b></button>`).join('')}${tradingOrderInvoiceFilters ? `<button type="button" class="chip" data-s="__pending_invoice">Pending Invoice<b>${pendingInvoiceOrders.size}</b></button><button type="button" class="chip" data-s="__invoiced">Invoiced<b>${invoicedOrderIds.size}</b></button>` : ''}</div>` : ''}${serviceInvoiceFilters ? '<button type="button" id="service-invoice-filter-toggle" class="task-filter-toggle" style="margin-left:auto" aria-label="Open filters" aria-expanded="false">⚙</button>' : ''}</div>
      <div id="rows"></div></div>`;
    if (mod === 'trading' || mod === 'rental') {
      const search = $('#q', main);
      const button = document.createElement('button'); button.type = 'button'; button.id = 'trading-filter-toggle'; button.className = 'task-filter-toggle';
      button.setAttribute('aria-label', 'Open filters'); button.setAttribute('aria-expanded', 'false'); button.textContent = '⚙'; button.style.marginLeft = 'auto'; search.closest('.toolbar').append(button);
      const backdrop = document.createElement('div'); backdrop.className = 'task-filter-backdrop'; backdrop.hidden = true;
      const panel = document.createElement('aside'); panel.className = 'task-filter-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Trading filters');
      panel.innerHTML = `<div class="task-filter-head"><h2>Filters</h2><button type="button" id="trading-filter-close" aria-label="Close filters">×</button></div>
        <div class="task-filter-body"><label>Customer<select id="trading-customer-filter"><option value="">All customers</option>${tradingCustomers.map((customer) => `<option>${esc(customer)}</option>`).join('')}</select></label>
        <label>Source<select id="trading-source-filter"><option value="">All sources</option>${tradingSources.map((source) => `<option>${esc(source)}</option>`).join('')}</select></label>
        <label>Branch<select id="trading-branch-filter"><option value="">All branches</option>${branchOptions.map((branch) => `<option>${esc(branch)}</option>`).join('')}</select></label>
        <label>Group by<select id="trading-group-by"><option value="">None</option><option value="date">Date</option><option value="branch">Branch</option><option value="customer">Customer</option><option value="status">Status</option></select></label>
        <h3>Date range</h3><div class="task-filter-dates"><label>From<input type="date" id="trading-date-from"></label><label>To<input type="date" id="trading-date-to"></label></div></div>
        <div class="task-filter-foot"><button type="button" class="btn" id="trading-filter-clear">Clear filters</button><button type="button" class="btn btn-primary" id="trading-filter-done">Done</button></div>`;
      main.append(backdrop, panel);
      const setFilterOpen = (open) => { panel.hidden = !open; backdrop.hidden = !open; button.setAttribute('aria-expanded', String(open)); if (open) $('#trading-branch-filter', panel).focus(); else button.focus(); };
      button.addEventListener('click', () => setFilterOpen(true));
      $('#trading-filter-close', panel).addEventListener('click', () => setFilterOpen(false));
      $('#trading-filter-done', panel).addEventListener('click', () => setFilterOpen(false));
      backdrop.addEventListener('click', () => setFilterOpen(false));
      panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') setFilterOpen(false); });
      $('#trading-branch-filter', panel).addEventListener('change', (event) => { selectedBranch = event.target.value; page = 1; draw(); });
      $('#trading-customer-filter', panel).addEventListener('change', (event) => { selectedCustomer = event.target.value; page = 1; draw(); });
      $('#trading-source-filter', panel).addEventListener('change', (event) => { selectedSource = event.target.value; page = 1; draw(); });
      $('#trading-group-by', panel).addEventListener('change', (event) => { selectedGroup = event.target.value; page = 1; draw(); });
      $('#trading-date-from', panel).addEventListener('change', (event) => { dateFrom = event.target.value; page = 1; draw(); });
      $('#trading-date-to', panel).addEventListener('change', (event) => { dateTo = event.target.value; page = 1; draw(); });
      $('#trading-filter-clear', panel).addEventListener('click', () => {
        selectedBranch = ''; selectedCustomer = ''; selectedSource = ''; selectedGroup = ''; dateFrom = ''; dateTo = ''; active = '';
        $('#trading-branch-filter', panel).value = ''; $('#trading-customer-filter', panel).value = ''; $('#trading-source-filter', panel).value = ''; $('#trading-group-by', panel).value = '';
        $('#trading-date-from', panel).value = ''; $('#trading-date-to', panel).value = '';
        page = 1; draw();
      });
    }
    if (serviceInvoiceFilters) {
      const button = $('#service-invoice-filter-toggle', main);
      const backdrop = document.createElement('div'); backdrop.className = 'task-filter-backdrop'; backdrop.hidden = true;
      const panel = document.createElement('aside'); panel.className = 'task-filter-panel'; panel.hidden = true; panel.setAttribute('aria-label', 'Service invoice filters');
      panel.innerHTML = '<div class="task-filter-head"><h2>Filters</h2><button type="button" id="service-invoice-filter-close" aria-label="Close filters">×</button></div>' +
        '<div class="task-filter-body"><label>Group by<select id="service-invoice-group-by"><option value="">None</option><option value="branch">Branch</option><option value="job">Job</option><option value="customer">Customer</option></select></label>' +
        '<label>Customer<select id="service-invoice-customer"><option value="">All customers</option>' + serviceInvoiceCustomers.map((customer) => '<option>' + esc(customer) + '</option>').join('') + '</select></label>' +
        '<h3>Invoice Date</h3><div class="task-filter-dates"><label>From<input type="date" id="service-invoice-date-from"></label><label>To<input type="date" id="service-invoice-date-to"></label></div>' +
        '<label>Status<select id="service-invoice-status"><option value="All">All</option><option value="Invoiced">Invoiced</option><option value="Completed">Completed</option><option value="Cancel">Cancel</option></select></label></div>' +
        '<div class="task-filter-foot"><button type="button" class="btn" id="service-invoice-filter-clear">Clear filters</button><button type="button" class="btn btn-primary" id="service-invoice-filter-done">Done</button></div>';
      main.append(backdrop, panel);
      const setFilterOpen = (open) => { panel.hidden = !open; backdrop.hidden = !open; button.setAttribute('aria-expanded', String(open)); if (open) $('#service-invoice-group-by', panel).focus(); else button.focus(); };
      button.addEventListener('click', () => setFilterOpen(true));
      $('#service-invoice-filter-close', panel).addEventListener('click', () => setFilterOpen(false));
      $('#service-invoice-filter-done', panel).addEventListener('click', () => setFilterOpen(false));
      backdrop.addEventListener('click', () => setFilterOpen(false));
      panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') setFilterOpen(false); });
      $('#service-invoice-group-by', panel).addEventListener('change', (event) => { selectedGroup = event.target.value; page = 1; draw(); });
      $('#service-invoice-customer', panel).addEventListener('change', (event) => { selectedCustomer = event.target.value; page = 1; draw(); });
      $('#service-invoice-date-from', panel).addEventListener('change', (event) => { dateFrom = event.target.value; page = 1; draw(); });
      $('#service-invoice-date-to', panel).addEventListener('change', (event) => { dateTo = event.target.value; page = 1; draw(); });
      $('#service-invoice-status', panel).addEventListener('change', (event) => { invoiceStatusFilter = event.target.value; page = 1; draw(); });
      $('#service-invoice-filter-clear', panel).addEventListener('click', () => {
        selectedGroup = ''; selectedCustomer = ''; dateFrom = ''; dateTo = ''; invoiceStatusFilter = 'All';
        $('#service-invoice-group-by', panel).value = '';
        $('#service-invoice-customer', panel).value = '';
        $('#service-invoice-date-from', panel).value = ''; $('#service-invoice-date-to', panel).value = '';
        $('#service-invoice-status', panel).value = 'All';
        page = 1; draw();
      });
    }
    const matchesServiceInvoiceStatus = (record) => {
      if (!serviceInvoiceFilters || invoiceStatusFilter === 'All') return true;
      if (invoiceStatusFilter === 'Invoiced') return ['Draft', 'Final'].includes(record.status);
      if (invoiceStatusFilter === 'Completed') return record.status === 'Paid';
      return record.status === 'Cancelled';
    };
    
      const draw = () => {
      const t = term.toLowerCase();
      const rows = (item.dispatchLevel ? base : item.itemLevel ? itemRows : base).filter((r) => matchesOrderChip(r, active) && (mod !== 'service' || !selectedBranch || serviceBranch(ent, r) === selectedBranch) && ((!['trading', 'rental'].includes(mod) && !serviceInvoiceFilters) || !selectedCustomer || String(r.customer || '') === selectedCustomer) && (!['trading', 'rental'].includes(mod) || !selectedBranch || String(r.branch || '') === selectedBranch) && (!['trading', 'rental'].includes(mod) || !selectedCustomer || String(r.customer || '') === selectedCustomer) && (!['trading', 'rental'].includes(mod) || !selectedSource || tradingSource(r) === selectedSource) && ((mod !== 'trading' && !serviceInvoiceFilters) || !dateFrom || String(r.date || '').slice(0, 10) >= dateFrom) && ((mod !== 'trading' && !serviceInvoiceFilters) || !dateTo || String(r.date || '').slice(0, 10) <= dateTo) && matchesServiceInvoiceStatus(r) && (!t || Object.values(r).some((v) => { const x = String(v); return !x.startsWith('data:') && x.replace(/data:image[^"]*/g, '').toLowerCase().includes(t); })));
      if ((['trading', 'rental'].includes(mod) || serviceInvoiceFilters) && selectedGroup) rows.sort((a, b) => {
        const key = (r) => selectedGroup === 'branch' ? String(r.branch || 'No branch') : selectedGroup === 'job' ? String(r.jobNo || 'No job') : selectedGroup === 'customer' ? String(r.customer || 'No customer') : selectedGroup === 'status' ? String(r[statusKey] || r.status || 'No status') : String(r.date || 'No date').slice(0, 10);
        return key(a).localeCompare(key(b), undefined, { numeric: true }) || String(a.date || '').localeCompare(String(b.date || ''));
      });
      page = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));
      const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
      $('#rows').innerHTML = rows.length ? `${item.itemLevel ? `<div class="tbl-wrap"><table class="cards"><thead><tr><th>Date</th><th>Job No.</th><th>Client Name</th><th>Item</th><th>Qty</th><th>Unit</th><th>Remarks</th><th class="acts">Actions</th></tr></thead><tbody>${pageRows.map((r) => `<tr><td>${esc(fmtDate(r.date))}</td><td>${esc(String(r.jobNo || '—').split(' — ')[0])}</td><td>${esc(r.customer || '—')}</td><td>${esc(r.itemName)}</td><td>${esc(r.itemQty || '—')}</td><td>${esc(r.itemUnit || '—')}</td><td>${esc(r.itemRemarks || '—')}</td>${actionsCell(ent, r.id, r.no, {})}</tr>`).join('')}</tbody></table></div>` : table(ent, cols, pageRows, { ...item, invoicedOrderIds, hideView: mod === 'trading', dispatchItemsAction: false, dispatchItemsMode: 'pending', related: mod === 'trading' ? ({ leads: 'lead', jobs: 'order', dispatch: 'dispatch' }[item.id] || '') : '' }, (mod === 'trading' || serviceInvoiceFilters) ? selectedGroup : '')}${paginationHtml(rows.length, page, pageSize)}` : (base.length ? `<div class="empty"><h3>No matches</h3><p>Try another search or filter.</p></div>` : emptyState(ent, item));
      enableTableDragScroll($('#rows'));
      main.querySelectorAll('.chip').forEach((c) => { const on = c.dataset.s === active; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); });
    };
    bindTradingItemRows($('#rows'));
    $('#rows').addEventListener('click', (event) => { const button = event.target.closest('[data-delete-dispatch]'); if (button) deleteTradingDispatch(button.dataset.deleteDispatch, Number(button.dataset.dispatchBatch)); });
    $('#rows').addEventListener('click', (event) => { const button = event.target.closest('[data-edit-dispatch]'); if (button) editTradingDispatch(button.dataset.editDispatch, Number(button.dataset.dispatchBatch)); });
    $('#rows').addEventListener('click', (e) => { const btn = e.target.closest('[data-page]'); if (!btn || btn.disabled) return; page = Number(btn.dataset.page); draw(); });
    $('#q').addEventListener('input', (e) => { term = e.target.value; page = 1; draw(); });
    $('#branch-filter')?.addEventListener('change', (e) => { selectedBranch = e.target.value; page = 1; draw(); });
    main.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', (e) => { active = c.dataset.s; page = 1; draw(); }));
    main.dataset.filter = JSON.stringify(item.filterDefaults || defaultsFrom(item.filter));
    draw();
  }

  const BADGE = { green: ['Complete', 'Attached', 'Closed', 'Won', 'Paid', 'Delivered', 'Available', 'Active', 'Done', 'Approved', 'Received', 'Received (GRN)', 'Settled', 'Invoiced', 'In Warranty', 'Under AMC', 'Final'], blue: ['Open', 'New', 'Assigned', 'Dispatched', 'On Rent', 'Ordered', 'Scheduled', 'Sent', 'Submitted', 'In Transit', 'Inspected', 'Items Added'], amber: ['In Progress', 'FSR Pending', 'Contacted', 'Quotation Sent', 'Follow-up', 'Draft', 'Return Due', 'Due', 'Expiring', 'Pending Approval', 'Under Maintenance', 'Low'], red: ['Cancel', 'Cancelled', 'Lost', 'Overdue', 'Expired', 'Rejected', 'Out of Warranty'], purple: ['Returned'] };
  const badge = (v) => { const c = Object.keys(BADGE).find((k) => BADGE[k].includes(v)) || 'gray'; return v ? `<span class="badge b-${c}">${esc(v)}</span>` : ''; };

  function cell(ent, k, r) {
    if (ent === 'counterSales' && k === 'orderDispatchQtySummary') { const lines = parseLines(r.items); const ordered = lines.reduce((sum, line) => sum + (Number(line.qty) || 0), 0); const dispatched = lines.reduce((sum, line, i) => sum + orderDispatchQty(r, i, line), 0); return `<td data-label="Qty" title="Dispatched quantity / ordered quantity">${esc(dispatched)} / ${esc(ordered)}</td>`; }
    if (ent === 'counterSales' && k === 'orderGstAmount') return `<td data-label="GST Amount (₹)">${r.gstRate === '' || r.gstRate == null ? '—' : inr(Math.round((Number(r.amount) || 0) * Number(r.gstRate)) / 100)}</td>`;
    if (ent === 'counterSales' && k === 'dispatchNo') return `<td data-label="Dispatch No">${esc(r.dispatchEntry?.challanNo || '—')}</td>`;
    if (k === 'no') return `<td class="no" data-label="No">${esc(r.no)}</td>`;
    const lab = esc(ent === 'invoices' ? colLabel(ent, k, r.type).replace(/\s*\(₹\)/g, '') : colLabel(ent, k, r.type));
    if (ent === 'leads' && k === 'quotePdf') return `<td data-label="${lab}">${r.quotePdf ? `<a href="${esc(r.quotePdf)}" download="${esc(r.quotePdfName || 'quotation.pdf')}" target="_blank" rel="noopener">View document</a>` : '—'}</td>`;
    if (ent === 'users' && k === 'loginId') return `<td data-label="${lab}">${esc(staffLogins[r.id] || '—')}</td>`;
    if (ent === 'users' && k === 'passwordStatus') return `<td data-label="${lab}">${staffLogins[r.id] ? 'Set' : 'Not set'}</td>`;
    if (k === 'total') { const t = (+r.taxable || 0) * (1 + (+r.gstRate || 0) / 100); return `<td data-label="${lab}">${inr(t)}</td>`; }
    if (k === 'stockFlag') return `<td data-label="${lab}">${badge(+r.stock <= +r.reorder ? 'Low' : 'OK')}</td>`;
    if (k === 'branch' && !r.branch && ['challans', 'invoices', 'fsr'].includes(ent)) return `<td data-label="${lab}">${esc(serviceBranch(ent, r) || '—')}</td>`;
    if (ent === 'leads' && k === 'leadRemarks') return `<td data-label="${lab}">${esc(r.cancelRemarks || r.followUpRemarks || r.approvalRemarks || '—')}</td>`;
    if (ent === 'counterSales' && k === 'pendingDispatchItems') { const items = pendingDispatchLines(r); return `<td data-label="${lab}">${items.length ? esc(items.map((line) => line.item + ' × ' + line.remainingQty).join(', ')) : '—'}</td>`; }
    if (ent === 'counterSales' && k === 'pendingDispatchQty') { const qty = pendingDispatchLines(r).reduce((sum, line) => sum + line.remainingQty, 0); return `<td data-label="${lab}">${qty}</td>`; }
    if (ent === 'counterSales' && ['dispatchItem', 'orderedQty', 'dispatchedQty', 'remainingQty', 'dispatchRemarks'].includes(k)) {
      const value = k === 'dispatchItem' ? r.dispatchItem : k === 'orderedQty' ? r.orderedQty : k === 'dispatchedQty' ? r.dispatchedQty : k === 'remainingQty' ? r.remainingQty : r.dispatchRemarks;
      return `<td data-label="${lab}">${esc(value === '' || value == null ? '—' : value)}</td>`;
    }
    if (ent === 'counterSales' && k === 'dispatchSummary') { const lines = orderDispatchItems(r); const summary = lines.length ? lines.map((line) => `${line.item || 'Item'} × ${line.dispatchQty || 0}${line.remark ? ` — ${line.remark}` : ''}`).join('<br>') : 'Not dispatched yet'; return `<td data-label="${lab}">${lines.length ? summary.split('<br>').map(esc).join('<br>') : esc(summary)}</td>`; }
    const f = fieldOf(ent, k) || {}; let v = r[k] ?? '';
    if (ent === 'invoices' && (v === '' || v == null) && ['gstAmount', 'roundOff', 'totalAmount'].includes(k)) {
      const amount = Number(r.billAmount) || 0;
      const gst = r.gstAmount === '' || r.gstAmount == null ? Math.round(amount * (Number(r.gstRate) || 0)) / 100 : Number(r.gstAmount);
      v = k === 'gstAmount' ? gst : k === 'roundOff' ? 0 : Math.round((amount + gst + (Number(r.roundOff) || 0)) * 100) / 100;
    }
    if (f.t === 'lines') { const l = parseLines(v); return `<td data-label="${lab}">${l.length ? l.map((x) => esc(`${x.item || ''}${x.qty ? ' × ' + x.qty + (x.unit ? ' ' + x.unit : '') : ''}`)).join('<br>') : esc(r.items || '')}</td>`; }
    if (f.t === 'subtasks') { const l = parseSubs(v); return `<td data-label="${lab}">${l.length ? `${l.filter((t) => subStatus(t) === 'Completed').length}/${l.length} done` : '—'}</td>`; }
    if (f.t === 'file') return `<td data-label="${lab}">${v ? badge('Attached') : ''}</td>`;
    if (ent === 'leads' && r.type === 'Service' && k === 'status') {
      const serviceStatus = v === 'Cancelled' ? 'Cancel' : v === 'Rejected' ? 'Qtn Rejected' : (v === 'Quotation Approved' || (v === 'Won' && r.quoteRequired === 'Yes' && !!r.quoteNo)) ? 'Qtn Approved' : (!r.visitTo && !r.jobNo && ['New', 'Contacted'].includes(v)) ? 'Pending Assigning' : v;
      return `<td data-label="${lab}">${badge(serviceStatus)}</td>`;
    }
    if (k === 'status' || f.k === E[ent].statusKey) return `<td data-label="${lab}">${badge(v)}</td>`;
    if (f.t === 'date') v = ent === 'amcContracts' ? amcDateLabel(v) : fmtDate(v); else if (f.t === 'money') v = ent === 'invoices' ? (v === '' ? '' : Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : inr(v); else if (f.t === 'ref' && v) v = String(v).split(' — ')[0];
    return `<td data-label="${lab}"${f.t === 'date' || /(^no$|No$|Number$|Date$)/i.test(k) ? ' class="nowrap-value"' : ''}>${esc(v)}</td>`;
  }
  const IC = {
    view: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    edit: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    del: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    related: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r=".5"/><circle cx="3.5" cy="12" r=".5"/><circle cx="3.5" cy="18" r=".5"/></svg>',
  };
  function openTradingDispatchItems(id, mode = 'pending') {
    const order = all('counterSales').find((entry) => entry.id === id);
    if (!order) return;
    const completedMode = mode === 'completed';
    let headers; let rows;
    if (completedMode) {
      headers = ['Dispatch Date', 'Batch', 'Item', 'Unit', 'Dispatched Qty', 'Dispatch By', 'Remarks', 'Document'];
      rows = orderDispatchHistory(order).flatMap((entry, batchIndex) => parseLines(entry.items).map((line) => {
        const documentUrl = entry.document || order.dispatchProof || '';
        const documentCell = documentUrl
          ? `<a href="${esc(documentUrl)}" target="_blank" rel="noopener noreferrer">${esc(entry.documentName || 'View document')}</a>`
          : '—';
        return `<tr><td>${esc(fmtDate(entry.date || order.dispatchDate || order.date))}</td><td>${batchIndex + 1}</td><td>${esc(line.item || '—')}</td><td>${esc(line.unit || '—')}</td><td>${esc(line.dispatchQty ?? line.qty ?? '—')}</td><td>${esc(entry.dispatchBy || order.dispatchBy || '—')}</td><td>${esc(line.remark || line.remarks || '—')}</td><td>${documentCell}</td></tr>`;
      })).join('');
    } else {
      headers = ['Item', 'Unit', 'Order Qty', 'Dispatched Qty', 'Pending Qty', 'Rate (₹)', 'Amount (₹)'];
      rows = parseLines(order.items).map((line, index) => {
        const ordered = Number(line.qty) || 0; const dispatched = orderDispatchQty(order, index, line); const pending = Math.max(0, ordered - dispatched);
        return `<tr><td>${esc(line.item || '—')}</td><td>${esc(line.unit || '—')}</td><td>${ordered}</td><td>${dispatched}</td><td><b>${pending}</b></td><td>${esc(line.rate == null ? '—' : inr(line.rate))}</td><td>${esc(line.amount == null ? '—' : inr(line.amount))}</td></tr>`;
      }).join('');
    }
    const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay';
    overlay.innerHTML = `<div class="drawer lg"><div class="drawer-h"><div><h2>${completedMode ? 'Dispatch Details' : 'Dispatch Items'} · ${esc(order.no)}</h2><span class="docno">${esc(order.customer || '—')} · ${esc(order.branch || '—')}</span></div><button class="x" type="button" aria-label="Close">×</button></div><div class="drawer-b" style="display:block"><div class="tbl-wrap"><table class="cards"><thead><tr>${headers.map((header) => `<th>${esc(header)}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}">${completedMode ? 'No dispatch entries found.' : 'No order items.'}</td></tr>`}</tbody></table></div></div><div class="drawer-f"><button type="button" class="btn" data-close-dispatch-items>Close</button><span class="sp"></span>${!completedMode && pendingDispatchLines(order).length ? `<button type="button" class="btn btn-primary" data-dispatch="${esc(order.id)}">Update Dispatch</button>` : ''}</div></div>`;
    document.body.appendChild(overlay); document.body.style.overflow = 'hidden';
    overlay.querySelector('.x').onclick = closeDrawer; overlay.querySelector('[data-close-dispatch-items]').onclick = closeDrawer;
    overlay.addEventListener('click', (event) => { if (event.target === overlay) closeDrawer(); });
    const updateButton = overlay.querySelector('[data-dispatch]');
    if (updateButton) updateButton.addEventListener('click', (event) => { event.stopPropagation(); closeDrawer(); openDispatchForm(order.id); });
  }

  function deleteTradingDispatch(id, batchIndex) {
    const order = all('counterSales').find((item) => item.id === id);
    if (!order) return;
    const activeInvoices = all('invoices').filter((invoice) => invoice.source === 'Trading' && invoice.status !== 'Cancelled' && matchesNo(invoice.jobNo, order.no));
    if (activeInvoices.length) return toast('Cancel invoice ' + activeInvoices.map((invoice) => invoice.no).join(', ') + ' before deleting a dispatch for this order');
    const history = tradingDispatchEntries(order), entry = history[batchIndex];
    if (!entry) return toast('Dispatch entry not found. Refresh and try again.');
    const challans = all('challans').filter((challan) => challan.type === 'Trading' && challan.jobNo === order.no);
    const matched = challans.filter((challan) => entry.challanNo && challan.no === entry.challanNo);
    if (matched.length !== 1) return toast('Cannot uniquely match this dispatch to its challan. Dispatch was not deleted.');
    if (!window.confirm('Delete dispatch ' + entry.challanNo + '? Its quantities will return to Pending Dispatch.')) return;
    const remaining = history.filter((_, index) => index !== batchIndex);
    const ordered = parseLines(order.items);
    const indexOfLine = (line) => line.lineIndex != null && line.lineIndex !== '' && Number.isInteger(Number(line.lineIndex)) ? Number(line.lineIndex) : ordered.findIndex((o) => o.item === line.item && (o.unit || '') === (line.unit || ''));
    if (history.some((batch) => parseLines(batch.items).some((line) => indexOfLine(line) < 0))) return toast('Dispatch items could not be matched to the order.');
    const consistent = ordered.every((item, index) => Math.abs(history.reduce((sum, batch) => sum + parseLines(batch.items).reduce((n, line) => n + (indexOfLine(line) === index ? Number(line.dispatchQty ?? line.qty) || 0 : 0), 0), 0) - orderDispatchQty(order, index, item)) < 0.000001);
    if (!consistent) return toast('Dispatch quantities do not match the order history. Dispatch was not deleted.');
    const totals = ordered.map((item, index) => remaining.reduce((sum, batch) => sum + parseLines(batch.items).reduce((n, line) => {
      const lineIndex = line.lineIndex != null && line.lineIndex !== '' && Number.isInteger(Number(line.lineIndex)) ? Number(line.lineIndex) : ordered.findIndex((o) => o.item === line.item && (o.unit || '') === (line.unit || ''));
      return n + (lineIndex === index ? Number(line.dispatchQty ?? line.qty) || 0 : 0);
    }, 0), 0));
    const dispatchItems = ordered.map((line, index) => ({ ...line, lineIndex: index, dispatchQty: totals[index] })).filter((line) => line.dispatchQty > 0);
    remove('challans', matched[0].id);
    update('counterSales', id, { dispatchHistory: JSON.stringify(remaining), dispatchItems: JSON.stringify(dispatchItems), dispatchQty: String(totals.reduce((n, qty) => n + qty, 0)), status: 'Open', challanNo: remaining.length ? (remaining[remaining.length - 1].challanNo || '') : '', dispatchDate: remaining.length ? (remaining[remaining.length - 1].date || '') : '', dispatchBy: remaining.length ? (remaining[remaining.length - 1].dispatchBy || '') : '', dispatchProof: remaining.length ? (remaining[remaining.length - 1].document || '') : '' });
    route(); toast('Dispatch deleted');
  }

  function editTradingDispatch(id, batchIndex) {
    const order = all('counterSales').find((r) => r.id === id);
    if (!order) return;
    const history = tradingDispatchEntries(order);
    const entry = history[batchIndex];
    if (!entry) return toast('Dispatch entry not found');
    const ordered = parseLines(order.items), oldLines = parseLines(entry.items);
    const indexFor = (line) => line.lineIndex != null && line.lineIndex !== '' && Number.isInteger(Number(line.lineIndex)) ? Number(line.lineIndex) : ordered.findIndex((item) => item.item === line.item && (item.unit || '') === (line.unit || ''));
    const rowHtml = oldLines.map((line, i) => {
      const index = indexFor(line), item = ordered[index] || {};
      const available = Math.max(0, (Number(item.qty) || 0) - orderDispatchQty(order, index, item) + (Number(line.dispatchQty ?? line.qty) || 0));
      return `<tr><td>${esc(line.item || '')}</td><td>${esc(line.unit || '')}</td><td>${esc(item.qty || 0)}</td><td><input class="edit-dispatch-qty" data-line="${i}" type="number" min="0" max="${available}" step="any" value="${esc(line.dispatchQty ?? line.qty ?? 0)}" required></td><td><input class="edit-dispatch-remark" data-line="${i}" value="${esc(line.remark || line.remarks || '')}"></td></tr>`;
    }).join('');
    const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay';
    overlay.innerHTML = `<div class="drawer lg"><div class="drawer-h"><h2>Edit Dispatch · ${esc(order.no)}</h2><button type="button" class="x" aria-label="Close">×</button></div><form class="drawer-b dispatch-form" id="edit-dispatch-form"><div class="fld"><label>Dispatch Date</label><input type="date" id="edit-dispatch-date" required value="${esc(entry.date || order.date || today())}"></div><div class="fld"><label>Dispatch By</label><input id="edit-dispatch-by" required value="${esc(entry.dispatchBy || order.dispatchBy || '')}"></div><div class="fld wide"><label>Dispatch Items</label><div class="dispatch-table-wrap"><table class="dispatch-items"><thead><tr><th>Item</th><th>Unit</th><th>Order Qty</th><th>Dispatch Qty</th><th>Remarks</th></tr></thead><tbody>${rowHtml}</tbody></table></div></div><div class="fld"><label>Dispatch Proof</label><input type="file" id="edit-dispatch-proof" accept="image/*,.pdf">${entry.document ? `<a href="${esc(entry.document)}" download="${esc(entry.documentName || 'document')}" target="_blank" rel="noopener">View attached file</a>` : ''}</div></form><div class="drawer-f"><button type="button" class="btn" data-edit-dispatch-close>Cancel</button><button type="submit" form="edit-dispatch-form" class="btn btn-primary">Save Dispatch</button></div></div>`;
    document.body.appendChild(overlay); overlay.querySelector('.x').onclick = closeDrawer; overlay.querySelector('[data-edit-dispatch-close]').onclick = closeDrawer;
    overlay.querySelector('#edit-dispatch-form').onsubmit = async (event) => {
      event.preventDefault();
      const user = overlay.querySelector('#edit-dispatch-by').value.trim(); if (!user) return toast('Enter Dispatch By');
      const changed = oldLines.map((line, i) => ({ ...line, lineIndex: indexFor(line), dispatchQty: Number(overlay.querySelector(`.edit-dispatch-qty[data-line="${i}"]`).value) || 0, remark: overlay.querySelector(`.edit-dispatch-remark[data-line="${i}"]`).value.trim() }));
      if (!changed.some((line) => line.dispatchQty > 0)) return toast('Enter at least one dispatch quantity');
      if (changed.some((line) => line.lineIndex < 0 || line.dispatchQty < 0)) return toast('Unable to match dispatch items to the order');
      const totals = ordered.map((line, i) => orderDispatchQty(order, i, line) - oldLines.filter((l) => indexFor(l) === i).reduce((n, l) => n + (Number(l.dispatchQty ?? l.qty) || 0), 0) + changed.filter((l) => l.lineIndex === i).reduce((n, l) => n + l.dispatchQty, 0));
      if (totals.some((qty, i) => qty < 0 || qty > (Number(ordered[i].qty) || 0))) return toast('Dispatch quantity cannot exceed the order quantity');
      for (const inv of all('invoices').filter((x) => x.source === 'Trading' && x.status !== 'Cancelled' && (x.jobNo === order.no || String(x.jobNo || '').startsWith(order.no + ' ')))) {
        const invoiced = parseLines(inv.materialInvoiceLines); if (!invoiced.length) return toast('Cannot change dispatch with an invoice without item details');
      }
      for (let i = 0; i < ordered.length; i++) {
        const invoices = all('invoices').filter((x) => x.source === 'Trading' && x.status !== 'Cancelled' && (x.jobNo === order.no || String(x.jobNo || '').startsWith(order.no + ' ')));
        const invoicedQty = invoices.reduce((n, inv) => n + parseLines(inv.materialInvoiceLines).filter((line) => indexFor(line) === i).reduce((sum, line) => sum + (Number(line.qty) || 0), 0), 0);
        if (totals[i] < invoicedQty) return toast('Dispatch quantity cannot be less than the invoiced quantity');
      }
      const file = overlay.querySelector('#edit-dispatch-proof').files[0]; if (file && file.size > MAX_FILE) return toast('File is larger than 1.5 MB');
      const documentData = file ? await readFile(file) : entry.document || '';
      const nextEntry = { ...entry, date: overlay.querySelector('#edit-dispatch-date').value, dispatchBy: user, document: documentData, documentName: file?.name || entry.documentName || '', items: changed.filter((line) => line.dispatchQty > 0) };
      const nextHistory = history.map((record, i) => i === batchIndex ? nextEntry : record);
      const dispatchItems = ordered.map((line, i) => ({ ...line, lineIndex: i, dispatchQty: totals[i] })).filter((line) => line.dispatchQty > 0);
      const challans = all('challans').filter((c) => c.type === 'Trading' && c.jobNo === order.no);
      const matchesChallan = (challan) => { const lines = parseLines(challan.lines); return lines.length === oldLines.length && oldLines.every((line) => lines.some((saved) => saved.item === line.item && (saved.unit || '') === (line.unit || '') && Number(saved.qty) === Number(line.dispatchQty ?? line.qty))); };
      const candidates = challans.filter(matchesChallan);
      if (challans.length && candidates.length !== 1) return toast('Cannot uniquely match this dispatch to its challan');
      if (candidates.length === 1) update('challans', candidates[0].id, { date: nextEntry.date, dispatchBy: user, lines: JSON.stringify(nextEntry.items.map((line) => ({ item: line.item, unit: line.unit || '', qty: line.dispatchQty, remarks: line.remark || '' }))) });
      update('counterSales', id, { dispatchHistory: JSON.stringify(nextHistory), dispatchItems: JSON.stringify(dispatchItems), dispatchQty: String(totals.reduce((n, q) => n + q, 0)), status: ordered.length && ordered.every((line, i) => totals[i] >= (Number(line.qty) || 0)) ? 'Dispatched' : 'Open' });
      closeDrawer(); route(); toast('Dispatch updated');
    };
  }

  function openDispatchForm(id) {
    const order = all('counterSales').find((r) => r.id === id);
    if (!order) return;
    const lines = parseLines(order.items);
    const saved = orderDispatchItems(order);
    const savedFor = (index, line) => saved.find((item) => Number.isInteger(item.lineIndex) && item.lineIndex === index)
      || (saved[index]?.item === line.item ? saved[index] : null)
      || saved.find((item) => item.item === line.item && (item.unit || '') === (line.unit || '')) || {};
    const lineRows = lines.length ? lines.map((line, i) => {
      const old = savedFor(i, line);
      const item = line.item || '';
      const orderedQty = Number(line.qty) || 0;
      const dispatchedQty = orderDispatchQty(order, i, line);
      const remainingQty = Math.max(0, orderedQty - dispatchedQty);
      return `<tr><td>${esc(item)}</td><td>${esc(orderedQty || '—')}</td><td>${esc(dispatchedQty || 0)}</td><td>${esc(remainingQty)}</td><td><input class="dispatch-line-qty" data-index="${i}" type="number" min="0" step="any" max="${esc(remainingQty)}" value="" aria-label="Dispatch quantity for ${esc(item)}" ${remainingQty <= 0 ? 'disabled' : ''}></td><td><input class="dispatch-line-remark" data-index="${i}" type="text" value="" aria-label="Remarks for ${esc(item)}" ${remainingQty <= 0 ? 'disabled' : ''}></td></tr>`;
    }).join('') : '<tr><td colspan="6">No order items found.</td></tr>';
    const wrap = document.createElement('div');
    wrap.id = 'overlay'; wrap.className = 'overlay';
    wrap.innerHTML = `<div class="drawer lg"><div class="drawer-h"><h2>Update Dispatch · ${esc(order.no || '')}</h2><button class="x" type="button" aria-label="Close">×</button></div>
      <form class="drawer-b dispatch-form" id="dispatch-form" novalidate>
        <div class="fld wide"><label>Dispatch Items</label><div class="dispatch-table-wrap"><table class="dispatch-items"><thead><tr><th>Item</th><th>Order Qty</th><th>Dispatched Qty</th><th>Pending Qty</th><th>Dispatch Qty</th><th>Remarks</th></tr></thead><tbody>${lineRows}</tbody></table></div></div>
        <div class="fld"><label for="dispatch-proof">Dispatch Proof</label><input id="dispatch-proof" type="file" accept="image/*,.pdf"></div>
        <div class="fld"><label for="dispatch-by">Dispatch By <span class="req" aria-hidden="true">*</span></label><input id="dispatch-by" type="text" value="${esc(order.dispatchBy || ME?.name || ME?.username || '')}" required></div>
      </form>
      <div class="drawer-f"><button type="button" class="btn" data-dispatch-cancel>Cancel</button><button type="submit" form="dispatch-form" class="btn btn-primary">Save Dispatch</button></div></div>`;
    document.body.appendChild(wrap);
    wrap.querySelector('.x').onclick = closeDrawer;
    wrap.querySelector('[data-dispatch-cancel]').onclick = closeDrawer;
    wrap.querySelector('#dispatch-by').focus();
    wrap.querySelector('#dispatch-form').onsubmit = async (event) => {
      event.preventDefault();
      const dispatchBy = wrap.querySelector('#dispatch-by').value.trim();
      if (!dispatchBy) return toast('Enter Dispatch By');
      const batch = [...wrap.querySelectorAll('.dispatch-line-qty')].map((input) => {
        const i = Number(input.dataset.index);
        const line = lines[i] || {};
        const qty = Number(input.value) || 0;
        const previous = orderDispatchQty(order, i, line);
        const ordered = Number(line.qty) || 0;
        if (qty < 0 || qty > Math.max(0, ordered - previous)) return { invalid: true };
        return { ...line, lineIndex: i, dispatchQty: qty, remark: wrap.querySelector(`.dispatch-line-remark[data-index="${i}"]`)?.value.trim() || '' };
      });
      if (batch.some((line) => line.invalid)) return toast('Dispatch quantity cannot exceed pending quantity');
      const newDispatchItems = batch.filter((line) => Number(line.dispatchQty) > 0);
      if (!newDispatchItems.length) return toast('Enter at least one dispatch quantity');
      const dispatchItems = lines.map((line, i) => {
        const old = savedFor(i, line);
        const added = newDispatchItems.find((entry) => entry.lineIndex === i);
        const qty = orderDispatchQty(order, i, line) + (Number(added?.dispatchQty) || 0);
        return { ...line, lineIndex: i, dispatchQty: qty, remark: added?.remark || old.remark || '' };
      }).filter((line) => Number(line.dispatchQty) > 0);
      const fullyDispatched = lines.length > 0 && lines.every((line, i) => orderDispatchQty(order, i, line) + (Number(newDispatchItems.find((entry) => entry.lineIndex === i)?.dispatchQty) || 0) >= (Number(line.qty) || 0));
      const totalQty = dispatchItems.reduce((sum, line) => sum + (Number(line.dispatchQty) || 0), 0);
      const file = wrap.querySelector('#dispatch-proof').files[0];
      const documentData = file ? await readFile(file) : '';
      const dispatchHistory = [...parseLines(order.dispatchHistory), { date: today(), dispatchBy, document: documentData, documentName: file?.name || '', items: newDispatchItems }];
      const patch = { dispatchQty: String(totalQty), dispatchItems: JSON.stringify(dispatchItems), dispatchHistory: JSON.stringify(dispatchHistory), dispatchBy, status: fullyDispatched ? 'Dispatched' : 'Open', dispatchDate: today() };
      if (documentData) patch.dispatchProof = documentData;
      update('counterSales', id, patch);
      const challan = insert('challans', {
        date: today(), type: 'Trading', jobNo: order.no, customer: order.customer,
        lines: JSON.stringify(newDispatchItems.map((line) => ({ item: line.item || '', qty: line.dispatchQty, unit: line.unit || '', remarks: line.remark || '' }))),
        status: 'Dispatched',
      }, true);
      dispatchHistory[dispatchHistory.length - 1].challanNo = challan.no;
      update('counterSales', id, { challanNo: challan.no, dispatchHistory: JSON.stringify(dispatchHistory) });
      closeDrawer(); route();
      toast(fullyDispatched ? `Order fully dispatched · Challan ${challan.no} created` : `Partial dispatch saved · Remaining items stay pending · Challan ${challan.no} created`);
    };
  }

  function challanHasInvoicedMaterial(challan) {
    if (!challan?.jobNo) return false;
    const job = all('serviceJobs').find((entry) => challan.jobNo === entry.no || String(challan.jobNo).startsWith(entry.no));
    if (!job) return false;
    const challanLines = parseLines(challan.lines);
    if (!challanLines.length && !challan.items) return false;
    const invoices = all('invoices').filter((invoice) => invoice.jobNo === job.no || String(invoice.jobNo || '').startsWith(job.no));
    return invoices.some((invoice) => {
      if (invoice.status === 'Cancelled') return false;
      let billedLines = [];
      try { billedLines = JSON.parse(invoice.materialInvoiceLines || '[]'); } catch (e) { billedLines = []; }
      let selectedLines = [];
      try { selectedLines = JSON.parse(invoice.selectedMaterials || '[]'); } catch (e) { selectedLines = []; }
      if (!Array.isArray(billedLines)) billedLines = [];
      if (!Array.isArray(selectedLines)) selectedLines = [];
      const materialLines = [...billedLines, ...selectedLines];
      const matchesLine = (source, billed) =>
        (Number(billed.qty) || 0) > 0 &&
        String(billed.item || '').trim().toLowerCase() === String(source.item || '').trim().toLowerCase() &&
        String(billed.unit || '').trim().toLowerCase() === String(source.unit || '').trim().toLowerCase();
      if (challanLines.length && challanLines.some((source) => materialLines.some((billed) => matchesLine(source, billed)))) return true;
      return Number(invoice.materialQtyInvoice) > 0 && (!materialLines.length || materialLines.some((billed) =>
        (Number(billed.qty) || 0) > 0 &&
        challanLines.some((source) => matchesLine(source, billed))
      ));
    });
  }

  const relatedTableSection = (title, headers, rows) => rows.length ? { title, headers, rows } : null;
  function tradingRelatedSections(kind, id) {
    const displayDate = (value) => value ? fmtDate(String(value).slice(0, 10)) : '—';
    const leadForOrder = (order) => all('leads').find((lead) => lead.type === 'Trading' && matchesNo(order?.leadNo, lead.no));
    const ordersForLead = (lead) => all('counterSales').filter((order) => matchesNo(order.leadNo, lead.no));
    const invoicesForOrders = (orders) => all('invoices').filter((invoice) => invoice.source === 'Trading' && orders.some((order) => matchesNo(invoice.jobNo, order.no)));
    const dispatchRowsForOrders = (orders) => orders.flatMap((order) => tradingDispatchEntries(order).flatMap((entry) =>
      parseLines(entry.items).map((line) => [entry.challanNo || '—', order.no, displayDate(entry.date), line.item || '—', line.dispatchQty ?? line.qty ?? '—', entry.dispatchBy || order.dispatchBy || '—', (entry.document || order.dispatchProof) ? { label: entry.documentName || 'View document', href: entry.document || order.dispatchProof } : '—', line.remark || line.remarks || '—'])));
    const sections = [];
    if (kind === 'lead') {
      const lead = all('leads').find((entry) => entry.id === id && entry.type === 'Trading');
      if (!lead) return sections;
      const orders = ordersForLead(lead);
      sections.push(relatedTableSection('Lead Details', ['Field', 'Value'], [
        ['Lead No.', lead.no], ['Date', displayDate(lead.date)], ['Customer', lead.customer], ['Address', lead.address], ['Contact Person', lead.contact], ['Mobile', lead.phone], ['Branch', lead.branch], ['Lead Description', lead.requirement], ['Lead Type', lead.type], ['Source', lead.source], ['Lead Owner', lead.owner], ['Quotation Required', lead.quoteRequired], ['Status', lead.status], ['Remarks', lead.cancelRemarks || lead.followUpRemarks], ['Cancel By', lead.cancelBy],
      ].filter(([, value]) => value != null && value !== '').map(([label, value]) => [label, value])));
      if (lead.followUpDate || lead.followUpRemarks || lead.followUpBy || ['Follow Up Again', 'Order Received', 'Cancelled', 'Quotation Required'].includes(lead.status)) {
        sections.push(relatedTableSection('Follow Up', ['Status', 'Follow Up By', 'Follow Up Date', 'Next Follow Up Date', 'Remarks'], [[lead.status || '—', lead.followUpBy || '—', displayDate(lead.followUpActionDate), displayDate(lead.followUpDate), lead.followUpRemarks || '—']]));
      }
      const quotationRows = all('quotations').filter((quote) => matchesNo(quote.leadNo, lead.no)).map((quote) =>
        [quote.no || quote.quoteNo || '—', displayDate(quote.date || quote.quoteDate), quote.amount || quote.quoteAmount ? inr(quote.amount || quote.quoteAmount) : '—', quote.status || '—']);
      if (lead.quoteNo || lead.quoteDate || lead.quoteAmount || lead.quotePdf) {
        quotationRows.unshift([lead.quoteNo || '—', displayDate(lead.quoteDate), lead.quoteAmount ? inr(lead.quoteAmount) : '—', lead.quotePdf ? 'PDF attached' : lead.status || '—']);
      }
      sections.push(relatedTableSection('Quotation', ['Quotation No.', 'Date', 'Amount', 'Status / File'], quotationRows));
      sections.push(relatedTableSection('Orders', ['Order No.', 'Order Date', 'Branch', 'Amount'], orders.map((order) =>
        [order.no, displayDate(order.date), order.branch || '—', order.amount ? inr(order.amount) : '—'])));
      sections.push(relatedTableSection('Order Items', ['Order No.', 'Item', 'Qty', 'Unit', 'Rate', 'Amount'], orders.flatMap((order) => parseLines(order.items).map((line) => [order.no, line.item || '—', line.qty ?? '—', line.unit || '—', line.rate == null ? '—' : inr(line.rate), line.amount == null ? '—' : inr(line.amount)]))));
      sections.push(relatedTableSection('Dispatch', ['Dispatch No.', 'Order No.', 'Dispatch Date', 'Item', 'Dispatch Qty', 'Dispatch By', 'Document', 'Remarks'], dispatchRowsForOrders(orders)));
      sections.push(relatedTableSection('Invoice', ['Invoice No.', 'Invoice Date', 'Order No.', 'Customer', 'Amount'], invoicesForOrders(orders).map((invoice) =>
        [invoice.no, displayDate(invoice.date), invoice.jobNo || '—', invoice.customer || '—', inr(invoice.totalAmount || invoice.taxable || invoice.billAmount)])));
    } else {
      const order = all('counterSales').find((entry) => entry.id === id);
      if (!order) return sections;
      const lead = leadForOrder(order);
      if (kind === 'order' || kind === 'dispatch') {
        sections.push(relatedTableSection('Order Details', ['Field', 'Value'], [
          ['Order No.', order.no], ['Date', displayDate(order.date)], ['Lead No.', String(order.leadNo || '').split(' — ')[0] || '—'], ['Customer', order.customer], ['Branch', order.branch], ['Taxable Amount', inr(order.amount)], ['Dispatch By', order.dispatchBy], ['Dispatch Date', displayDate(order.dispatchDate)], ['Dispatch Document', order.dispatchProof ? 'Attached' : '—'],
        ].filter(([, value]) => value != null && value !== '').map(([label, value]) => [label, value])));
      }
      if (kind === 'order' && lead) {
        sections.push(relatedTableSection('Lead', ['Lead No.', 'Date', 'Customer', 'Branch', 'Lead Owner', 'Status'], [[lead.no, displayDate(lead.date), lead.customer || '—', lead.branch || '—', lead.owner || '—', lead.status || '—']]));
      }
      if (kind === 'dispatch') {
        sections.push(relatedTableSection('Orders', ['Order No.', 'Order Date', 'Lead No.', 'Customer', 'Branch', 'Amount'], [[order.no, displayDate(order.date), String(order.leadNo || '—').split(' — ')[0], order.customer || '—', order.branch || '—', inr(order.amount)]]));
      }
      if (kind === 'order' || kind === 'dispatch') sections.push(relatedTableSection('Order Items', ['Order No.', 'Item', 'Qty', 'Unit', 'Rate', 'Amount'], parseLines(order.items).map((line) => [order.no, line.item || '—', line.qty ?? '—', line.unit || '—', line.rate == null ? '—' : inr(line.rate), line.amount == null ? '—' : inr(line.amount)])));
      if (kind === 'order' || kind === 'dispatch') sections.push(relatedTableSection('Dispatch', ['Dispatch No.', 'Order No.', 'Dispatch Date', 'Item', 'Dispatch Qty', 'Dispatch By', 'Document', 'Remarks'], dispatchRowsForOrders([order])));
      sections.push(relatedTableSection('Invoice', ['Invoice No.', 'Invoice Date', 'Order No.', 'Customer', 'Amount'], invoicesForOrders([order]).map((invoice) =>
        [invoice.no, displayDate(invoice.date), invoice.jobNo || '—', invoice.customer || '—', inr(invoice.totalAmount || invoice.taxable || invoice.billAmount)])));
    }
    return sections.filter(Boolean);
  }

  function openTradingRelated(kind, id) {
    const sections = tradingRelatedSections(kind, id);
    if (!sections.length) return;
    const lead = kind === 'lead' ? all('leads').find((entry) => entry.id === id) : null;
    const order = kind !== 'lead' ? all('counterSales').find((entry) => entry.id === id) : null;
    const subtitle = lead ? lead.no + ' — ' + (lead.customer || '') : order ? order.no + ' — ' + (order.customer || '') : '';
    const overlay = document.createElement('div'); overlay.id = 'overlay'; overlay.className = 'overlay';
    const drawer = document.createElement('div'); drawer.className = 'drawer lg'; drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-modal', 'true');
    const heading = document.createElement('div'); heading.className = 'drawer-h';
    const headingText = document.createElement('div');
    const title = document.createElement('h2'); title.textContent = 'Related Records'; title.id = 'trading-related-title';
    const sub = document.createElement('span'); sub.className = 'docno'; sub.textContent = subtitle;
    headingText.append(title, sub);
    const close = document.createElement('button'); close.className = 'x'; close.type = 'button'; close.setAttribute('aria-label', 'Close'); close.textContent = '×';
    heading.append(headingText, close); drawer.appendChild(heading);
    const body = document.createElement('div'); body.className = 'drawer-b'; body.style.display = 'block';
    sections.forEach((section) => {
      const sectionEl = document.createElement('section');
      const sectionTitle = document.createElement('h3'); sectionTitle.className = 'infoh'; sectionTitle.textContent = section.title;
      const wrap = document.createElement('div'); wrap.className = 'tbl-wrap';
      const tableEl = document.createElement('table'); tableEl.className = 'infotbl';
      const thead = document.createElement('thead'); const headRow = document.createElement('tr');
      section.headers.forEach((label) => { const th = document.createElement('th'); th.textContent = label; headRow.appendChild(th); });
      thead.appendChild(headRow); tableEl.appendChild(thead);
      const tbody = document.createElement('tbody');
      section.rows.forEach((row) => { const tr = document.createElement('tr'); row.forEach((value) => { const td = document.createElement('td'); if (value && typeof value === 'object' && value.href) { const link = document.createElement('a'); link.href = value.href; link.textContent = value.label || 'Open document'; link.target = '_blank'; link.rel = 'noopener noreferrer'; td.appendChild(link); } else td.textContent = String(value ?? '—'); tr.appendChild(td); }); tbody.appendChild(tr); });
      tableEl.appendChild(tbody); wrap.appendChild(tableEl); sectionEl.append(sectionTitle, wrap); body.appendChild(sectionEl);
    });
    const footer = document.createElement('div'); footer.className = 'drawer-f';
    const closeButton = document.createElement('button'); closeButton.type = 'button'; closeButton.className = 'btn'; closeButton.textContent = 'Close';
    closeButton.addEventListener('click', closeDrawer); close.addEventListener('click', closeDrawer);
    footer.appendChild(closeButton); drawer.append(body, footer); overlay.appendChild(drawer);
    overlay.addEventListener('click', (event) => { if (event.target === overlay) closeDrawer(); });
    document.body.appendChild(overlay); document.body.style.overflow = 'hidden'; close.focus();
  }
  function actionsCell(ent, id, what, opts = {}) {
    const n = esc(what || E[ent].one);
    const tradeLabel = opts.tradeAction === 'Follow Up' ? 'Follow Up' : opts.tradeAction === 'Create Order' ? 'Create Order' : 'Update';
    const extra = opts.tradeAction ? `<button class="ib" type="button" data-trade-action="${esc(opts.tradeAction)}" data-id="${esc(id)}" title="${tradeLabel}" aria-label="${tradeLabel}">${opts.tradeAction === 'Follow Up' ? '☎' : opts.tradeAction === 'Create Order' ? '+' : '✓'}</button>` : '';
    const dispatchOrder = all('counterSales').find((r) => r.id === id);
    const dispatchItems = opts.dispatchItemsAction ? `<button class="ib" type="button" data-dispatch-items="${esc(id)}" data-dispatch-items-mode="${esc(opts.dispatchItemsMode || 'pending')}" title="View dispatch items" aria-label="View dispatch items">${IC.related}</button>` : '';
    const dispatch = opts.dispatchAction && dispatchOrder && ['Open', 'Dispatched'].includes(dispatchOrder.status) && orderHasPendingDispatch(dispatchOrder) ? `<button class="ib" type="button" data-dispatch="${esc(id)}" title="Update Dispatch" aria-label="Update Dispatch">✓</button>` : '';
    const related = opts.related && tradingRelatedSections(opts.related, id).length ? `<button class="ib" type="button" data-related="${esc(opts.related)}" data-id="${esc(id)}" title="Related records" aria-label="Related records">${IC.related}</button>` : '';
    const assign = opts.assignLead ? `<button type="button" class="ib" data-rowact="assign-visit" data-ent="${ent}" data-id="${esc(id)}" aria-label="Update Assignee ${n}" title="Update Assignee">${svg('leads', 17, 'currentColor')}</button>` : '';
    const view = opts.hideView ? '' : `<button type="button" class="ib" data-rowact="view" data-ent="${ent}" data-id="${esc(id)}" aria-label="View ${n}" title="View">${IC.view}</button>`;
    const edit = opts.cancelled ? '' : `<button type="button" class="ib" ${opts.dispatchBatch ? `data-edit-dispatch="${esc(id)}" data-dispatch-batch="${opts.dispatchBatch - 1}"` : `data-rowact="${opts.assignVisit ? 'assign-visit' : 'edit'}"`} data-ent="${ent}" data-id="${esc(id)}" aria-label="${opts.assignVisit ? 'Update Assignee' : 'Edit'} ${n}" title="${opts.assignVisit ? 'Update Assignee' : 'Edit'}">${opts.assignVisit ? svg('leads', 17, 'currentColor') : IC.edit}</button>`;
    const dispatchDelete = opts.dispatchBatch ? `<button type="button" class="ib ib-del" data-delete-dispatch="${esc(id)}" data-dispatch-batch="${opts.dispatchBatch - 1}" title="Delete dispatch" aria-label="Delete dispatch">${IC.del}</button>` : '';
    const invoiceCancel = opts.cancelInvoice && !opts.cancelled ? `<button type="button" class="ib ib-del" data-cancel-service-invoice="${esc(id)}" title="Cancel invoice" aria-label="Cancel invoice ${n}">×</button>` : '';
    const deleteButton = E[ent].noDelete || opts.noDel || opts.cancelInvoice ? '' : `<button type="button" class="ib ib-del" data-rowact="del" data-ent="${ent}" data-id="${esc(id)}" aria-label="${opts.deleteLocked ? 'Cannot delete invoiced material' : 'Delete ' + n}" title="${opts.deleteLocked ? 'Material is invoiced and cannot be deleted' : 'Delete'}"${opts.deleteLocked ? ' disabled' : ''}>${IC.del}</button>`;
    return `<td class="acts" data-label="Actions"><span class="actbtns">${extra}${dispatchItems}${dispatch}${related}${assign}${view}${edit}${dispatchDelete}${invoiceCancel}${deleteButton}</span></td>`;
  }
  function tradingItemDetail(headers, rows, span) {
    return `<tr class="order-items-detail" hidden><td colspan="${span}"><div class="tbl-wrap"><table class="cards"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((v) => `<td>${esc(v ?? '')}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No items</td></tr>`}</tbody></table></div></td></tr>`;
  }
  function bindTradingItemRows(root) {
    let startX = null;
    root.addEventListener('mousedown', (e) => { startX = e.clientX; });
    const toggle = (row) => { const detail = row.nextElementSibling; if (detail?.classList.contains('order-items-detail')) { detail.hidden = !detail.hidden; row.setAttribute('aria-expanded', String(!detail.hidden)); } };
    root.addEventListener('click', (e) => { const row = e.target.closest('tr[data-expand-items]'); if (!row || e.target.closest('button,a,input,select,textarea') || (startX !== null && Math.abs(e.clientX - startX) >= 6)) return; toggle(row); });
    root.addEventListener('keydown', (e) => { const row = e.target.closest('tr[data-expand-items]'); if (!row || e.target !== row || !['Enter', ' '].includes(e.key)) return; e.preventDefault(); toggle(row); });
  }
  function table(ent, cols, rows, item = {}, groupBy = '') {
    let lastGroup = null;
    const body = rows.map((r) => {
      let heading = '';
      if (groupBy) {
        const key = groupBy === 'branch' ? String(r.branch || 'No branch') : groupBy === 'job' ? String(r.jobNo || 'No job') : groupBy === 'customer' ? String(r.customer || 'No customer') : groupBy === 'status' ? String(r[E[ent].statusKey || 'status'] || r.status || 'No status') : String(r.date || 'No date').slice(0, 10);
        if (key !== lastGroup) {
          const label = groupBy === 'date' && key !== 'No date' ? fmtDate(key) : key;
          const groupLabel = ({ date: 'Date', branch: 'Branch', job: 'Job', customer: 'Customer', status: 'Status' })[groupBy] || 'Group';
          heading = `<tr class="group-row"><th colspan="${cols.length + 1}" style="text-align:left;background:#f1f5f9">${groupLabel}: ${esc(label)}</th></tr>`;
          lastGroup = key;
        }
      }
      const expandable = ent === 'counterSales' && (['jobs', 'pending-dispatch', 'dispatch'].includes(item.id)) && item.hideView;
      const detail = item.id === 'pending-dispatch' && expandable ? tradingItemDetail(['Item', 'Unit', 'Order Qty', 'Dispatched Qty', 'Pending Qty'], pendingDispatchLines(r).map((line) => [line.item, line.unit, line.orderedQty, line.dispatchedQty, line.remainingQty]), cols.length + 1) : item.id === 'dispatch' && expandable ? tradingItemDetail(['Dispatch Date', 'Item', 'Unit', 'Dispatch Qty', 'Dispatch By', 'Remarks'], (r.dispatchEntry ? [r.dispatchEntry] : tradingDispatchEntries(r)).flatMap((entry) => parseLines(entry.items).map((line) => [fmtDate(entry.date), line.item, line.unit, line.dispatchQty ?? line.qty, entry.dispatchBy || '', line.remark || line.remarks || ''])), cols.length + 1) : expandable ? `<tr class="order-items-detail" hidden><td colspan="${cols.length + 1}"><div class="tbl-wrap"><table class="cards"><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Rate (₹)</th><th>Amount (₹)</th></tr></thead><tbody>${parseLines(r.items).map((line) => `<tr><td>${esc(line.item || '—')}</td><td>${esc(line.qty ?? '')}</td><td>${esc(line.unit || '')}</td><td>${inr(line.rate)}</td><td>${inr(line.amount !== '' && line.amount != null ? line.amount : (Number(line.qty) || 0) * (Number(line.rate) || 0))}</td></tr>`).join('') || '<tr><td colspan="5">No items</td></tr>'}</tbody></table></div></td></tr>` : '';
      return `${heading}<tr ${expandable ? 'data-expand-items tabindex="0" aria-expanded="false" style="cursor:pointer"' : ''}>${cols.map((k) => item.id === 'jobs' && item.hideView && k === 'status' && item.invoicedOrderIds?.has(r.id) ? `<td data-label="Status">${badge('Invoiced')}</td>` : item.id === 'jobs' && item.hideView && k === 'status' && r.status === 'Open' ? `<td data-label="Status">${badge('Pending Dispatch')}</td>` : cell(ent, k, r)).join('')}${actionsCell(ent, r.id, r.no || E[ent].label(r), { tradeAction: item.tradeAction, dispatchAction: item.id === 'pending-dispatch', dispatchItemsAction: item.dispatchItemsAction, dispatchItemsMode: item.dispatchItemsMode, related: item.related, dispatchBatch: item.id === 'dispatch' && item.hideView ? r.dispatchBatch : 0, assignVisit: item.id === 'pending-visit', assignLead: item.id === 'pending-assign', deleteLocked: ent === 'challans' && challanHasInvoicedMaterial(r), hideView: item.hideView, cancelInvoice: item.cancelInvoiceAction, cancelled: item.cancelInvoiceAction && r.status === 'Cancelled', noDel: (item.id === 'dispatch' && item.hideView) || item.cancelInvoiceAction })}</tr>${detail}`;
    }).join('');
    return `<div class="tbl-wrap"><table class="cards"><thead><tr>${cols.map((k) => `<th scope="col">${esc(item.hideView && ent === 'leads' && k === 'no' ? 'Lead No' : item.hideView && ent === 'leads' && k === 'date' ? 'Lead Date' : item.hideView && ent === 'counterSales' && k === 'no' ? 'Order No' : item.hideView && ent === 'counterSales' && k === 'date' ? (item.id === 'dispatch' ? 'Dispatch Date' : 'Order Date') : k === 'orderDispatchQtySummary' ? 'Qty' : k === 'dispatchNo' ? 'Dispatch No' : k === 'orderGstAmount' ? 'GST Amount (₹)' : ent === 'invoices' ? colLabel(ent, k, item.filter?.type).replace(/\s*\(₹\)/g, '') : colLabel(ent, k, item.filter?.type))}</th>`).join('')}<th scope="col" class="acts">Actions</th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function assignVisit(id) {
    const lead = all('leads').find(r => r.id === id);
    if (!lead || !['Service', 'Rental'].includes(lead.type) || String(lead.visitTo || '').trim() || (lead.type === 'Service' ? lead.status === 'Cancelled' : !canCancelLead(lead))) return;
    closeDrawer();
    const wrap = document.createElement('div');
    wrap.id = 'overlay';
    wrap.className = 'overlay';
    wrap.innerHTML = `<div class="drawer"><div class="drawer-h"><h2>Update Assignee</h2><button class="x" type="button" aria-label="Close">×</button></div>
      <form class="drawer-b" id="assign-visit"><div class="fld wide"><label for="visit-person">Assignee Person Name <span class="req" aria-hidden="true">*</span></label>
      <select id="visit-person" required><option value="">Select person</option>${refOptions({ref:'users'}).map(name => `<option>${esc(name)}</option>`).join('')}</select></div></form>
      <div class="drawer-f"><button type="submit" form="assign-visit" class="btn btn-primary">Save</button></div></div>`;
    document.body.appendChild(wrap);
    wrap.querySelector('.x').onclick = closeDrawer;
    const person = wrap.querySelector('select');
    person.focus();
    wrap.querySelector('form').onsubmit = event => {
      event.preventDefault();
      if (!person.value || String(lead.visitTo || '').trim() || (lead.type === 'Service' ? lead.status === 'Cancelled' : !canCancelLead(lead))) return;
      const changes = { visitTo: person.value, assignedTimestamp: new Date().toISOString() };
      if (lead.type === 'Rental') Object.assign(changes, { assignDate: today(), assignBy: ME?.name || '' });
      update('leads', id, changes);
      closeDrawer();
      route();
    };
  }

  function tradingAction(id, stage) {
    const lead = all('leads').find(r => r.id === id);
    if (!lead || (lead.type === 'Trading' && !canCancelLead(lead)) || (['Service', 'Rental'].includes(lead.type) && isCancelledLead(lead)) || !['Trading', 'Service', 'Rental'].includes(lead.type)) return;
    if (stage === 'Create Order') {
      if (!['Quotation Approved', 'Order Received'].includes(lead.status)) return;
      openForm('counterSales', null, { leadNo: E.leads.label(lead), customer: lead.customer, branch: lead.branch });
      return;
    }
    const follow = stage === 'Follow Up';
    const entry = stage === 'Quotation Required';
    if (!follow && stage !== lead.status && !(stage === 'Quotation Required' && (isUnstartedServiceQuote(lead) || isUnstartedRentalQuote(lead)))) return;
    const status = { k: 'outcome', l: 'Status', t: 'select', req: true, placeholder: 'Select status', o: ['Order Received', 'Cancel Lead', 'Follow Up Again', 'Quotation Required'] };
    const quoteInputFields = ['Service', 'Rental'].includes(lead.type) ? quoteFields.map((f) => ({ ...f, l: ({ quoteNo: 'Qtn No.', quoteDate: 'Qtn Dt.', quoteAmount: 'Qtn Amount', quotePdf: 'Qtn Document' })[f.k] || f.l })) : quoteFields;
    const fields = follow ? [status, { k: 'followUpRemarks', l: 'Remarks', t: 'textarea', req: true }, { k: 'followUpDate', l: 'Next Follow Up Date', t: 'date', req: true, showIf: { k: 'outcome', v: 'Follow Up Again' } }] : stage === 'Check Quotation' ? [...quoteInputFields, { k: 'checkedBy', l: 'Checked By', t: 'text' }] : stage === 'Send Quotation' ? [...quoteInputFields, { k: 'sendBy', l: 'Send By', t: 'text' }, { k: 'sendMode', l: 'Send Mode', t: 'select', o: ['WhatsApp', 'Email', 'Courier', 'Hand Delivery', 'Other'], placeholder: 'Select send mode', req: true }] : stage === 'Pending Approval' ? [...quoteInputFields, { k: 'approvalDecision', l: 'Status', t: 'select', o: ['Revise', 'Approved', 'Rejected'], req: true, placeholder: 'Select status' }, { k: 'approvalRemarks', l: 'Remarks', t: 'textarea', wide: true }] : quoteInputFields;
    closeDrawer();
    const wrap = document.createElement('div');
    wrap.id = 'overlay'; wrap.className = 'overlay';
    cur = lead;
    wrap.innerHTML = `<div class="drawer"><div class="drawer-h"><h2>${esc(stage)} · ${esc(lead.no)}</h2><button class="x" type="button" aria-label="Close">×</button></div>
      <form id="trade-form" class="drawer-b trading-form${follow ? ' follow-up-form' : entry ? ' quote-entry-form' : ''}" novalidate>${fields.map(f => `<div class="fld"${f.showIf ? ' hidden' : ''}><label for="f_${f.k}">${esc(f.l)}${f.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>${input(f, ['checkedBy','sendBy'].includes(f.k) ? (lead[f.k] || ME?.name || ME?.username || '') : lead[f.k])}</div>`).join('')}${stage === 'Check Quotation' ? '<div class="fld wide revise-field"><label>Revise</label><button type="button" class="btn" data-revise>Revise</button></div>' : ''}</form>
      <div class="drawer-f"><button class="btn" type="button" data-cancel>Cancel</button><span class="sp"></span><button class="btn btn-primary" form="trade-form">${follow ? 'Save' : stage === 'Pending Approval' ? 'Update' : stage === 'Send Quotation' ? 'Mark as Sent' : 'Update'}</button></div></div>`;
    document.body.appendChild(wrap);
    wrap.querySelector('.x').onclick = closeDrawer;
    wrap.querySelector('[data-cancel]').onclick = () => { if (window.confirm('Are you sure you want to cancel? Any unsaved changes will be lost.')) closeDrawer(); };
    const form = wrap.querySelector('form');
    if (follow) form.elements.outcome.onchange = () => { form.elements.followUpDate.closest('.fld').hidden = form.elements.outcome.value !== 'Follow Up Again'; };
    if (!follow && !entry) form.querySelectorAll('input,select,textarea').forEach(el => { el.disabled = true; });
    if (stage === 'Send Quotation' && form.elements.sendMode) form.elements.sendMode.disabled = false;
    if (stage === 'Pending Approval') ['approvalDecision','approvalRemarks'].forEach(k => { if (form.elements[k]) form.elements[k].disabled = false; });
    const finish = (patch) => { update('leads', id, patch); closeDrawer(); route(); };
    const revise = wrap.querySelector('[data-revise]');
    if (revise) revise.onclick = () => { if (window.confirm('Are you sure you want to revise this quotation? It will return to Quotation Required.')) finish({ status: 'Quotation Required' }); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (entry && form.elements.quotePdf.files[0] && !/\.pdf$/i.test(form.elements.quotePdf.files[0].name)) return toast('Select a PDF file');
      const patch = follow || entry ? await collect(fields, 'f_', lead) : stage === 'Send Quotation' ? await collect(fields.filter(f => ['sendBy','sendMode'].includes(f.k)), 'f_', lead) : stage === 'Pending Approval' ? await collect(fields.filter(f => ['approvalDecision','approvalRemarks'].includes(f.k)), 'f_', lead) : {};
      if (!patch) return;
      if (stage === 'Check Quotation') patch.checkedBy = ME?.name || ME?.username || '';
      if (stage === 'Pending Approval' && ['Revise','Cancel'].includes(patch.approvalDecision) && !window.confirm(`Are you sure you want to ${patch.approvalDecision.toLowerCase()} this quotation?`)) return;
      if (follow) {
        patch.followUpBy = ME?.name || ME?.username || '';
        patch.followUpActionDate = today();
        patch.status = patch.outcome === 'Cancel Lead' ? 'Cancelled' : patch.outcome;
        delete patch.outcome;
        if (patch.status !== 'Follow Up Again') patch.followUpDate = '';
        if (patch.status === 'Quotation Required') patch.quoteRequired = 'Yes';
      } else if (stage === 'Pending Approval') {
        const decision = patch.approvalDecision;
        patch.status = decision === 'Revise' ? 'Quotation Required' : decision === 'Rejected' ? 'Rejected' : lead.type === 'Service' && lead.jobNo ? 'Won' : 'Quotation Approved';
        delete patch.approvalDecision;
      } else {
        patch.status = quoteStages[quoteStages.indexOf(stage) + 1] || 'Quotation Approved';
      }
      if (patch.status === 'Cancelled') { patch.cancelBy = ME?.name || ME?.username || ''; patch.cancelRemarks = patch.followUpRemarks || patch.approvalRemarks || ''; }
      finish(patch);
    };
  }

  function emptyState(ent, item = {}) {
    if (item.empty) return `<div class="empty"><h3>${esc(item.empty)}</h3></div>`;
    if (item.noAdd) return '<div class="empty"><h3>No inactive AMCs</h3></div>';
    if (ent === 'challans') return '';
    return `<div class="empty"><h3>No ${esc(plural(E[ent].one.toLowerCase()))} yet</h3><p>Create the first one to see it here.</p><button class="btn btn-dark" type="button" data-act="new" data-ent="${ent}">+ New ${esc(E[ent].one)}</button></div>`;
  }

  // ---------- form drawer ----------
  // Enter in a field moves to the next field instead of submitting the form
  const enterNext = (e) => {
    if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    const els = [...e.currentTarget.querySelectorAll('input,select,textarea')]; const i = els.indexOf(e.target);
    if (i > -1 && els[i + 1]) els[i + 1].focus();
  };
  // picking a customer fills its contact, phone, branch and site/address from the Customer master
  // picking a linked record fills (and locks) fields copied from it
  const LINKS = {
    challans: { jobNo: { ent: 'serviceJobs', map: { customer: 'customer' } } },
    invoices: { jobNo: { ent: 'serviceJobs', map: { customer: 'customer', branch: 'branch' } } },
    serviceJobs: { leadNo: { ent: 'leads', map: { customer: 'customer', branch: 'branch', site: 'address' } } },
    counterSales: { leadNo: { ent: 'leads', map: { customer: 'customer', branch: 'branch' } } },
  };
  function jobDocumentEntity(ent, record) {
    const source = ent === 'challans' ? record.type : ent === 'invoices' ? record.source : '';
    return { Trading: 'counterSales', Rental: 'rentalJobs' }[source] || 'serviceJobs';
  }

  function setVal(k, v) {
    const el = $('#f_' + k); if (!el || v == null || v === '') return;
    if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === v)) el.insertAdjacentHTML('beforeend', `<option>${esc(v)}</option>`);
    el.value = v; const fl = el.closest('.fld'); if (fl) fl.classList.remove('err'); if (el.tagName === 'TEXTAREA') grow(el);
  }
  function applyLocks(ent) {
    (E[ent].fields || []).filter((f) => f.lockBy).forEach((f) => {
      const src = $('#f_' + f.lockBy); const el = $('#f_' + f.k); if (!src || !el) return;
      const locked = !!src.value || !!f.lockAlways; el.disabled = locked;
      if (f.lockAlways && !src.value && el.tagName === 'SELECT') { el.value = ''; if (el.options[0]) el.options[0].textContent = `Select ${(fieldOf(ent, f.lockBy) || {}).l || 'link'} first`; } el.classList.toggle('locked', locked);
      const plus = el.closest('.refrow') && el.closest('.refrow').querySelector('.plus'); if (plus) plus.hidden = locked;
    });
  }
  function onLinkChange(ent, k, value, data) {
    const link = (LINKS[ent] || {})[k]; if (!link) return false;
    const rec = byNoPrefix(k === 'jobNo' ? jobDocumentEntity(ent, data) : link.ent, value);
    if (rec && link.map.customer && ent !== 'challans') fillFromCustomer(rec.customer);
    if (rec) Object.entries(link.map).forEach(([to, from]) => setVal(to, rec[from]));
    applyLocks(ent); return true;
  }
  function fillFromCustomer(name) {
    const c = all('customers').find((r) => r.name === name);
    const branch = $('#f_branch');
    if (branch && branch.disabled && branch.tagName === 'INPUT') branch.value = c?.branch || '';
    if (!c) return;
    const map = { contact: c.contact, phone: c.phone, branch: c.branch, site: c.address, address: c.address, email: c.email };
    Object.entries(map).forEach(([k, v]) => {
      const el = $('#f_' + k); if (!el || !v) return;
      if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === v)) el.insertAdjacentHTML('beforeend', `<option>${esc(v)}</option>`);
      el.value = v; const fl = el.closest('.fld'); if (fl) fl.classList.remove('err');
    });
  }
  // text wraps: text boxes grow to fit their content
  const grow = (t) => {
    if (t.closest('.subrow')) { t.style.minHeight = '0px'; t.style.minHeight = Math.max(42, t.scrollHeight) + 'px'; return; }
    t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px';
  };
  const growAll = (root) => root.querySelectorAll('textarea').forEach(grow);
  const onGrow = (e) => { if (e.target.tagName === 'TEXTAREA') grow(e.target); };
  const clearErr = (e) => { const fl = e.target.closest && e.target.closest('.fld'); if (fl) fl.classList.remove('err'); };
  const MAX_FILE = 1.5 * 1024 * 1024;
  function readFile(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); }); }
  async function collect(fields, prefix, existing) {
    const vals = {}; let bad = null;
    for (const f of fields) {
      if (f.hidden || f.virtual) continue;
      const el = $('#' + prefix + f.k);
      if (!el) continue;
      if (prefix === 'f_' && ['visitTo', 'chargeable', 'followUpDate'].includes(f.k) && el?.closest('.fld')?.hidden) continue;
      if (f.showIf && el.closest('.fld').hidden) { vals[f.k] = ''; continue; }
      if (f.t === 'file') {
        const file = el.files && el.files[0];
        if (file && file.size > MAX_FILE) { toast('File is larger than 1.5 MB. Please attach a smaller PDF or photo.'); return null; }
        if (file) { vals[f.k] = await readFile(file); vals[f.k + 'Name'] = file.name; }
        const has = file || (existing && existing[f.k]);
        const miss = !!(f.req && !has); el.closest('.fld').classList.toggle('err', miss); if (miss && !bad) bad = el;
        continue;
      }
      if (f.t === 'yesno') { const c = el.querySelector('input:checked'); vals[f.k] = c ? c.value : ''; }
      else if (f.t === 'lines') {
        const lineRows = [...el.querySelectorAll('.subrow')];
        if (f.requiredCols?.length) {
          for (const row of lineRows) {
            const missing = f.requiredCols.find((key) => !String(row.querySelector('.l-' + key)?.value || '').trim());
            if (missing) { el.closest('.fld').classList.add('err'); if (!bad) bad = row.querySelector('.l-' + missing) || el; break; }
          }
        }
        if (f.minQtyFor) {
          for (const row of lineRows) {
            const item = row.querySelector('.l-item')?.value || '';
            const unit = row.querySelector('.l-unit')?.value || '';
            const qtyInput = row.querySelector('.l-qty');
            const qty = Number(qtyInput?.value) || 0;
            const minQty = Number(f.minQtyFor({ item, unit })) || 0;
            if (qty + 1e-9 < minQty) {
              toast('Issue quantity for ' + (item || 'this material') + ' cannot be less than returned quantity (' + minQty + ').');
              qtyInput?.focus(); return null;
            }
          }
          if (existing) {
            const originalLines = parseLines(existing[f.k]);
            for (const original of originalLines) {
              const minQty = Number(f.minQtyFor(original)) || 0;
              if (minQty <= 0) continue;
              const updatedQty = lineRows.filter((row) => (row.querySelector('.l-item')?.value || '') === (original.item || '') && (row.querySelector('.l-unit')?.value || '') === (original.unit || ''))
                .reduce((sum, row) => sum + (Number(row.querySelector('.l-qty')?.value) || 0), 0);
              if (updatedQty + 1e-9 < minQty) {
                toast('Keep ' + original.item + ' at or above the returned quantity (' + minQty + '); it cannot be removed.');
                return null;
              }
            }
          }
        }
        vals[f.k] = JSON.stringify(lineRows.map((row) => { const o = {}; f.cols.forEach((c) => { if (c.t === 'computed' && c.k === 'amount') { const qty = Number(row.querySelector('.l-qty')?.value) || 0; const rate = Number(row.querySelector('.l-rate')?.value) || 0; const days = Number(row.querySelector('.l-days')?.value) || 1; o[c.k] = (Math.round(qty * rate * days * 100) / 100).toFixed(2); } else if (c.t === 'display') o[c.k] = row.querySelector('.l-' + c.k)?.dataset.value || row.querySelector('.l-' + c.k)?.textContent.trim() || ''; else if (c.t !== 'computed') o[c.k] = row.querySelector('.l-' + c.k)?.value.trim() || ''; }); return o; }).filter((o) => Object.values(o).some(Boolean)));
      }
      else if (f.t === 'subtasks') vals[f.k] = JSON.stringify([...el.querySelectorAll('.subrow')].map((r) => ({ task: r.querySelector('.s-task').value.trim(), assigned: r.querySelector('.s-assigned').value, assignee: r.querySelector('.s-who').value, completed: r.querySelector('.s-done').value, rate: r.querySelector('.s-rate').value.trim(), qty: r.querySelector('.s-qty').value.trim() || '1', amount: Math.round((Number(r.querySelector('.s-rate').value) || 0) * (Number(r.querySelector('.s-qty').value) || 1) * 100) / 100, remarks: r.querySelector('.s-rem').value.trim(), photos: JSON.parse(r.querySelector('.s-photos').value || '[]') })).filter((t) => t.task || t.assignee || t.rate || t.photos.length));
      else if (f.t === 'multiref') vals[f.k] = [...el.querySelectorAll('input:checked')].map((c) => c.value).join(', ');
      else vals[f.k] = el.value.trim();
      const miss = !!(f.req && !vals[f.k]); el.closest('.fld').classList.toggle('err', miss); if (miss && !bad) bad = el;
    }
    if (bad) { bad.focus(); toast('Please fill the required fields marked *'); return null; }
    return vals;
  }
  const TRANSACTIONAL = ['leads', 'serviceJobs', 'rentalJobs', 'amcContracts', 'counterSales', 'quotations'];
  const canQuickAdd = (ent) => !TRANSACTIONAL.includes(ent);
  function refOptionsHtml(f, v) {
    const opts = refOptions(f); const one = E[f.ref].one.toLowerCase();
    const first = opts.length ? `Select ${one}` : (canQuickAdd(f.ref) ? `No ${plural(one)} yet — tap + to add` : `No ${plural(one)} yet`);
    const keep = v && !opts.includes(v) ? `<option selected>${esc(v)}</option>` : '';
    return `<option value="">${esc(first)}</option>${keep}${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}`;
  }
  function quickAdd(ent, done) {
    const cfg = E[ent]; const old = $('#qa'); if (old) old.remove(); const keepCur = cur; cur = {};
    const box = document.createElement('div'); box.className = 'overlay qa'; box.id = 'qa';
    const fields = cfg.fields;
    box.innerHTML = `<div class="drawer" role="dialog" aria-modal="true" aria-labelledby="qah">
      <div class="drawer-h"><div><h2 id="qah">Add ${esc(cfg.one)}</h2><span class="docno">Saved to Masters and selected in your form</span></div>
      <button class="x" type="button" aria-label="Close" data-qact="close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
      <form class="drawer-b" id="qafrm" novalidate>${fields.filter((f) => !f.hidden).map((f) => {
        let ctl = input(f, typeof f.def === 'function' ? f.def() : f.def);
        ctl = ctl.replace(/id="f_/g, 'id="qa_').replace(/<button type="button" class="plus"[\s\S]*?<\/button>/, '');
        return `<div class="fld${f.wide ? ' wide' : ''}"><label for="qa_${f.k}">${esc(f.l)}${f.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>${ctl}</div>`;
      }).join('')}</form>
      <div class="drawer-f"><span class="sp"></span><button class="btn" type="button" data-qact="close">Cancel</button><button class="btn btn-primary" type="submit" form="qafrm">Add ${esc(cfg.one)}</button></div></div>`;
    cur = keepCur; document.body.appendChild(box);
    const close = () => box.remove();
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-qact=close]')) close(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    ['input', 'change'].forEach((ev) => box.addEventListener(ev, clearErr));
    box.addEventListener('input', onGrow); requestAnimationFrame(() => growAll(box));
    const first = box.querySelector('input,select,textarea'); if (first) first.focus();
    $('#qafrm').addEventListener('keydown', enterNext);
    $('#qafrm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const vals = await collect(fields, 'qa_', null); if (!vals) return;
      const rec = insert(ent, vals); close(); toast(`${cfg.one} added`); done(rec);
    });
  }
  const splitMulti = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
  function multiHtml(f, v) {
    const sel = splitMulti(v); const opts = refOptions(f); sel.forEach((x) => { if (!opts.includes(x)) opts.push(x); });
    if (!opts.length) return `<span class="hint">No ${esc(plural(E[f.ref].one.toLowerCase()))} yet — tap + to add</span>`;
    return opts.map((o) => `<label class="mchip"><input type="checkbox" value="${esc(o)}"${sel.includes(o) ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('');
  }
  function refOptions(f) {
    let recs = all(f.ref); if (f.filterRef) recs = recs.filter(f.filterRef);
    return recs.map((r) => E[f.ref].label(r));
  }
  let cur = {};
  function input(f, v, editable = false) {
    const id = 'f_' + f.k; const val = esc(v ?? '');
    if (f.t === 'select') return `<select id="${id}" name="${f.k}">${f.req && !f.placeholder ? '' : `<option value="">${esc(f.placeholder || '')}</option>`}${f.o.map((o) => `<option${String(v) === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (f.t === 'textarea') return `<textarea id="${id}" name="${f.k}">${val}</textarea>`;
    if (f.customerBranch) return `<input id="${id}" name="${f.k}" value="${val}" readonly>`;
    if (f.t === 'ref') {
      const sel = `<select id="${id}" name="${f.k}">${refOptionsHtml(f, v)}</select>`;
      if (!canQuickAdd(f.ref)) return sel;
      return `<div class="refrow">${sel}<button type="button" class="plus" data-qa="${f.ref}" data-for="${f.k}" aria-label="Add new ${esc(E[f.ref].one.toLowerCase())}" title="Add new ${esc(E[f.ref].one.toLowerCase())}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button></div>`;
    }
    if (f.t === 'multiref') {
      const plus = canQuickAdd(f.ref) ? `<button type="button" class="plus" data-qa="${f.ref}" data-for="${f.k}" aria-label="Add new ${esc(E[f.ref].one.toLowerCase())}" title="Add new ${esc(E[f.ref].one.toLowerCase())}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg></button>` : '';
      return `<div class="refrow"><div class="multi" id="${id}" role="group" aria-label="${esc(f.l)}">${multiHtml(f, v)}</div>${plus}</div>`;
    }
    if (f.t === 'jobdc') return `<div class="jobinfo"><h3 class="infoh">Material Issues & Returns</h3>${cur.no ? challanTable(challansFor(cur.no)) : ''}</div>`;
    if (f.t === 'jobinfo') return `<div class="jobinfo" id="${id}">${jobInfoHtml(cur.jobNo, jobDocumentEntity('invoices', cur), editable)}</div>`;
    if (f.t === 'rentalmaterialsummary') return rentalInvoiceMaterialSummaryHtml(cur?.jobNo || '');
    if (f.t === 'rentalreturninfo') return rentalReturnSummaryHtml(cur?.jobNo || '');
    if (f.t === 'lines') {
      let list = parseLines(v);
      if (!list.length && f.orderItems && typeof v === 'string' && v.trim()) list = v.split(/\r?\n/).map((item) => item.trim()).filter(Boolean).map((item) => ({ item }));
      if (!list.length) list = [{}];
      return `<div class="subs${f.orderItems ? ' order-lines' : ''}${f.rentalReturn ? ' rental-return-lines' : ''}" id="${id}"><div class="subgrid"><div class="subhead" style="grid-template-columns:${gridCols(f)}">${f.cols.map((c) => `<span>${esc(c.l)}</span>`).join('')}<span></span></div><div class="sublist" data-field="${f.k}">${list.map((r, i) => lineRow(f, r, f.orderItems && i === list.length - 1)).join('')}</div></div>${f.orderItems ? `<div class="order-total"><span>Order Total</span><strong id="${id}_total">₹ 0.00</strong></div>` : `<button type="button" class="btn btn-sm" data-line="add" data-field="${f.k}">+ Add item</button>`}</div>`;
    }
    if (f.t === 'subtasks') { const list = parseSubs(v); return `<div class="subs" id="${id}"><div class="subgrid"><div class="subhead"><span>Particular</span><span>Assigned Date</span><span>Assignee</span><span class="col-complete">Complete Date</span><span class="col-rate">Rate</span><span class="col-qty">Qty</span><span class="col-amount">Amount</span><span class="col-remarks">Remarks</span><span class="col-photos">Photos (max 5)</span><span></span></div><div class="sublist">${list.map(subRow).join('')}</div></div><button type="button" class="btn btn-sm" data-sub="add">+ Add Task</button><span class="material-actions"><button type="button" class="btn btn-sm btn-dark" data-material-issue-job="${esc(cur?.id || '')}">+ Material Issue</button><button type="button" class="btn btn-sm" data-material-return-job="${esc(cur?.id || '')}">+ Material Return</button></span></div>`; }
    if (f.t === 'yesno') return `<div class="seg" id="${id}" role="radiogroup" aria-label="${esc(f.l)}">${['Yes', 'No'].map((o) => `<label><input type="radio" name="${id}" value="${o}"${String(v) === o ? ' checked' : ''}><span>${o}</span></label>`).join('')}</div>`;
    if (f.t === 'file') return `<input id="${id}" name="${f.k}" type="file" accept="${f.accept || '.pdf,image/*'}">${v ? `<a class="hint" href="${esc(v)}" download="${esc(cur[f.k + 'Name'] || 'document')}" target="_blank" rel="noopener">View attached file</a>` : ''}`;
    const type = f.t === 'money' || f.t === 'number' ? 'number' : f.t === 'date' ? 'date' : f.t === 'tel' ? 'tel' : f.t === 'email' ? 'email' : 'text';
    return `<input id="${id}" name="${f.k}" type="${type}"${type === 'number' ? ' step="any" inputmode="decimal"' : ''} value="${val}"${f.readOnly ? ' readonly' : ''}>`;
  }
  const JOB_RECORDS = {
    serviceJobs: [['challans', 'jobNo'], ['fsr', 'jobNo'], ['invoices', 'jobNo']],
    counterSales: [['challans', 'jobNo'], ['invoices', 'jobNo']],
    rentalJobs: [['challans', 'jobNo'], ['returns', 'rentalJob'], ['rentalBilling', 'rentalJob'], ['invoices', 'jobNo']],
    amcContracts: [['pmVisits', 'contract']],
  };
  const matchesNo = (value, no) => Boolean(no && typeof value === 'string' && (value === no || value.startsWith(no + ' ')));

  function leadJobs(lead) {
    return Object.keys(JOB_RECORDS).flatMap((ent) => all(ent)
      .filter((job) => matchesNo(job.leadNo, lead.no) || (!job.leadNo && matchesNo(lead.jobNo, job.no)))
      .map((job) => ({ ent, job })));
  }

  function canCancelLead(lead) {
    if (!lead || lead.status === 'Cancelled') return false;
    if (lead.type === 'Trading') return !all('counterSales').some((order) => matchesNo(order.leadNo, lead.no));
    if (lead.type === 'Rental') {
      const hasIssuedMaterial = all('challans').some((issue) => issue.type === 'Rental' && issue.materialType !== 'Return' && issue.status !== 'Cancelled' && matchesNo(issue.jobNo, lead.no));
      const hasRentalInvoice = all('invoices').some((invoice) => invoice.source === 'Rental' && matchesNo(invoice.jobNo, lead.no));
      return !hasIssuedMaterial && !hasRentalInvoice && !lead.jobNo && !leadJobs(lead).length;
    }
    return !lead.jobNo && !leadJobs(lead).length;
  }

  function canShowCancelLead(lead) {
    if (!lead) return false;
    if (lead.type === 'Service' && (lead.jobNo || leadJobs(lead).length || ['Quotation Approved', 'Qtn Approved', 'Rejected', 'Qtn Rejected'].includes(lead.status) || (lead.status === 'Won' && lead.quoteRequired === 'Yes' && !!lead.quoteNo))) return false;
    return canCancelLead(lead);
  }

  function cancelLead(id) {
    const lead = all('leads').find((rec) => rec.id === id);
    if (!canShowCancelLead(lead)) return;
    if (lead.type === 'Rental') {
      const wrap = document.createElement('div');
      wrap.id = 'overlay'; wrap.className = 'overlay';
      const cancelBy = ME?.name || ME?.username || '';
      wrap.innerHTML = `<div class="drawer"><div class="drawer-h"><div><h2>Cancel Rental Lead</h2><span class="docno">${esc(lead.no)}</span></div><button class="x" type="button" aria-label="Close">×</button></div>
        <form class="drawer-b" id="rental-lead-cancel-form">
          <div class="fld"><label for="rental-lead-cancel-date">Cancel Date <span class="req" aria-hidden="true">*</span></label><input id="rental-lead-cancel-date" type="date" value="${today()}" required></div>
          <div class="fld"><label for="rental-lead-cancel-by">Cancel By</label><input id="rental-lead-cancel-by" value="${esc(cancelBy)}" readonly></div>
          <div class="fld wide"><label for="rental-lead-cancel-remarks">Cancel Remarks <span class="req" aria-hidden="true">*</span></label><textarea id="rental-lead-cancel-remarks" required></textarea></div>
        </form>
        <div class="drawer-f"><button class="btn" type="button" data-cancel-close>Back</button><span class="sp"></span><button class="btn btn-danger" type="submit" form="rental-lead-cancel-form">Cancel Lead</button></div></div>`;
      document.body.appendChild(wrap); document.body.style.overflow = 'hidden';
      const close = () => closeDrawer();
      wrap.querySelector('.x').addEventListener('click', close);
      wrap.querySelector('[data-cancel-close]').addEventListener('click', close);
      wrap.querySelector('form').addEventListener('submit', (event) => {
        event.preventDefault();
        const cancelDate = wrap.querySelector('#rental-lead-cancel-date').value;
        const cancelByValue = wrap.querySelector('#rental-lead-cancel-by').value.trim();
        const cancelRemarks = wrap.querySelector('#rental-lead-cancel-remarks').value.trim();
        if (!cancelDate || !cancelRemarks) return;
        if (!canCancelLead(lead)) { closeDrawer(); toast('This Rental Lead cannot be cancelled after material issue.'); return; }
        update('leads', id, { status: 'Cancelled', cancelDate, cancelBy: cancelByValue, cancelRemarks });
        closeDrawer(); route(); toast('Rental Lead cancelled');
      });
      wrap.querySelector('#rental-lead-cancel-date').focus();
      return;
    }
    if (!window.confirm(`Cancel lead ${lead.no}?`)) return;
    update('leads', id, { status: 'Cancelled', cancelDate: today(), cancelRemarks: lead.cancelRemarks || lead.followUpRemarks || '', cancelBy: ME?.name || ME?.username || '' });
    closeDrawer();
    route();
    toast('Lead cancelled');
  }

  function recordButton(ent, rec) {
    return `<button type="button" class="lead-record" data-detail-entity="${ent}" data-detail-id="${esc(rec.id)}">${esc(rec.no || E[ent].one)}</button>`;
  }

  function detailTable(headers, rows, empty) {
    if (!rows.length) return `<p class="muted">${esc(empty)}</p>`;
    return `<div class="tbl-wrap"><table class="infotbl"><thead><tr>${headers.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell || '—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function jobDetailSections(ent, job, includeItems) {
    const related = Object.fromEntries(JOB_RECORDS[ent].map(([type, field]) => [
      type, all(type).filter((rec) => matchesNo(rec[field], job.no)),
    ]));
    const jobItems = parseSubs(job.subtasks);
    const items = job.items || job.dgUnit;
    const jobRows = jobItems.map((item) => [
      esc(item.task), esc(fmtDate(item.assigned)), esc(item.assignee),
      esc(fmtDate(item.completed)), esc(item.rate ?? '—'), esc(taskQty(item)), esc(taskAmount(item).toFixed(2)), esc(item.remarks), badge(subStatus(item)),
    ]);
    const materialTotals = new Map();
    (related.challans || []).forEach((challan) => {
      const isReturn = challan.materialType === 'Return';
      const lines = parseLines(challan.lines);
      (lines.length ? lines : [{ item: challan.items, qty: 0, unit: '' }]).forEach((line) => {
        const key = (line.item || '—') + '|' + (line.unit || '');
        const row = materialTotals.get(key) || { item: line.item || '—', unit: line.unit || '', issue: 0, returned: 0 };
        const qty = Number(line.qty) || 0;
        if (isReturn) row.returned += qty; else row.issue += qty;
        materialTotals.set(key, row);
      });
    });
    const invoicedQty = new Map();
    (related.invoices || []).forEach((invoice) => {
      let lines = [];
      try { lines = JSON.parse(invoice.materialInvoiceLines || '[]'); } catch (e) { /* older invoices */ }
      if (!Array.isArray(lines)) return;
      lines.forEach((line) => {
        const key = (line.item || '') + '|' + (line.unit || '');
        invoicedQty.set(key, (invoicedQty.get(key) || 0) + (Number(line.qty) || 0));
      });
    });
    const materialRows = [...materialTotals.values()].map((row) => [
      esc(row.item), esc(row.unit || '—'), esc(String(row.issue)), esc(String(row.issue)),
      esc(String(row.returned)), esc(String(row.issue - row.returned)),
      esc(invoicedQty.has(row.item + '|' + row.unit) ? String(invoicedQty.get(row.item + '|' + row.unit)) : '—'),
    ]);
    const invoiceRows = (related.invoices || []).map((invoice) => [
      recordButton('invoices', invoice), esc(fmtDate(invoice.date)),
      inr(invoice.billAmount !== '' && invoice.billAmount != null ? invoice.billAmount
        : invoice.taxable !== '' && invoice.taxable != null ? Number(invoice.taxable) * (1 + (Number(invoice.gstRate) || 0) / 100) : null),
    ]);
    const otherRows = Object.entries(related).filter(([type]) => !['challans', 'invoices'].includes(type))
      .flatMap(([type, records]) => records.map((rec) => [esc(E[type].one), recordButton(type, rec), badge(rec.status)]));
    return `${includeItems ? `<h4>Job Items</h4>${items && !jobRows.length ? `<p class="detail-text">${esc(items)}</p>`
      : detailTable(['Particular', 'Assigned Date', 'Assignee', 'Complete Date', 'Rate', 'Qty', 'Amount', 'Remarks', 'Status'], jobRows, 'No job items yet.')}` : ''}
      ${ent === 'counterSales' ? '' : `<h4>Material</h4>${detailTable(['Item', 'Unit', 'Qty', 'Issue', 'Return', 'Balance', 'Invoice Qty'], materialRows, 'No material records yet.')}`}
      <h4>Invoices</h4>${detailTable(['Invoice No.', 'Date', 'Amount'], invoiceRows, 'No invoices yet.')}
      ${otherRows.length ? `<h4>Other Related Records</h4>${detailTable(['Record Type', 'Document No.', 'Status'], otherRows, '')}` : ''}`;
  }

  function openDetailRecord(ent, id, onClose) {
    if (ent === 'leads') return openLeadDetails(id, onClose);
    openForm(ent, id, null, null, true, onClose);
  }

  function openLeadDetails(id, onClose) {
    const lead = all('leads').find((rec) => String(rec.id) === String(id));
    if (!lead) return;
    const jobs = leadJobs(lead);
    const quotations = all('quotations').filter((rec) => matchesNo(rec.leadNo, lead.no));
    const rentalLead = lead.type === 'Rental';
    const rentalBalances = rentalLead ? rentalMaterialBalances().filter((row) => row.lead.id === lead.id) : [];
    const rentalIssues = rentalLead ? rentalIssueRecords().filter((row) => rentalLeadForNo(row.jobNo)?.id === lead.id) : [];
    const rentalReturns = rentalLead ? rentalReturnRecords().filter((row) => rentalLeadForNo(row.jobNo)?.id === lead.id) : [];
    const rentalInvoices = rentalLead ? all('invoices').filter((row) => row.source === 'Rental' && rentalLeadForNo(row.jobNo)?.id === lead.id) : [];
    const rentalIssueRows = (records) => records.map((record) => {
      const lines = parseLines(record.lines);
      const materialText = lines.map((line) => esc(line.item || '—') + ' · ' + esc(line.qty ?? 0) + ' ' + esc(line.unit || '')).join('<br>');
      return [esc(fmtDate(record.date)), esc(record.no || '—'), materialText || '—', esc(record.issueBy || '—'), badge(record.status || 'Completed')];
    });
    const fields = E.leads.fields.filter((f) => !f.hidden && !['customer', 'date', 'type', 'requirement'].includes(f.k)
      && String(lead[f.k] ?? '').trim() !== '');
    const detailRows = [['Lead No.', lead.no], ['Date', fmtDate(lead.date)], ['Customer', lead.customer], ['Lead Type', lead.type], ['Status', lead.status === 'Won' && lead.jobNo ? 'Converted' : lead.status], ['Lead Description', lead.requirement], ...fields.map((f) => [f.l, lead[f.k]])].filter(([, value]) => value != null && String(value).trim() !== '').map(([label, value]) => [esc(label), esc(value)]);
    closeDrawer();
    const wrap = document.createElement('div');
    wrap.className = 'overlay';
    wrap.id = 'overlay';
    wrap.innerHTML = `<div class="drawer lead-details" role="dialog" aria-modal="true" aria-labelledby="lead-title">
      <div class="drawer-h">
        <div><button type="button" class="btn btn-sm" data-lead-action="back">${onClose ? '← Back to Job' : '← Back to Leads'}</button>
        <h2 id="lead-title">Lead ${esc(lead.no)}</h2>
        <div class="muted">${[lead.customer, lead.type, fmtDate(lead.date)].filter(Boolean).map(esc).join(' · ')}</div></div>
        ${badge(lead.status === 'Won' && lead.jobNo ? 'Converted' : lead.status)}
      </div>
      <div class="lead-detail-body">
        ${detailRows.length ? `<section class="lead-panel"><h3>Lead Details</h3>
          ${detailTable(['Field', 'Value'], detailRows, '')}
        </section>` : ''}
        ${rentalBalances.length ? `<section class="lead-panel"><h3>Rental</h3>
          ${detailTable(['Rental', 'Unit', 'Issued Qty', 'Returned Qty', 'Pending Return Qty', 'Invoiced Qty', 'Pending Invoice Qty'], rentalBalances.map((row) => [esc(row.item), esc(row.unit || '—'), esc(row.issued), esc(row.returned), esc(row.returnBalance), esc(row.invoiced), esc(row.invoiceBalance)]), '')}
        </section>` : ''}
        ${rentalIssues.length ? `<section class="lead-panel"><h3>Rental Issues</h3>
          ${detailTable(['Issue Date', 'Issue No.', 'Rental / Qty', 'Issue By', 'Status'], rentalIssueRows(rentalIssues), '')}
        </section>` : ''}
        ${rentalReturns.length ? `<section class="lead-panel"><h3>Rental Returns</h3>
          ${detailTable(['Return Date', 'Return No.', 'Rental / Qty', 'Received By', 'Status'], rentalIssueRows(rentalReturns), '')}
        </section>` : ''}
        ${rentalInvoices.length ? `<section class="lead-panel"><h3>Rental Invoices</h3>
          ${detailTable(['Invoice No.', 'Date', 'Amount', 'GST', 'Total', 'Status'], rentalInvoices.map((invoice) => [recordButton('invoices', invoice), esc(fmtDate(invoice.date)), esc(inr(invoice.billAmount || invoice.amount)), esc(inr(invoice.gstAmount)), esc(inr(invoice.totalAmount)), badge(invoice.status || 'Draft')]), '')}
        </section>` : ''}
        ${jobs.length ? `<section class="lead-panel"><h3>Related Jobs</h3>
          ${jobs.map(({ ent, job }) => `<article class="detail-job">
            <h4>${esc(ent === 'serviceJobs' ? 'Service Job' : E[ent].one)} ${recordButton(ent, job)} ${badge(job.status)}</h4>
            ${jobDetailSections(ent, job, true)}
          </article>`).join('')}
        </section>` : ''}
        ${quotations.length ? `<section class="lead-panel"><h3>Quotations</h3>
          ${detailTable(['Quotation No.', 'Date', 'Amount', 'Status'], quotations.map((rec) => [recordButton('quotations', rec), esc(fmtDate(rec.date)), inr(rec.amount), badge(rec.status)]), '')}
        </section>` : ''}
      </div>
      <div class="drawer-f">${canShowCancelLead(lead) ? '<button type="button" class="btn btn-danger" data-lead-action="cancel">Cancel Lead</button>' : ''}
        <span class="sp"></span><button type="button" class="btn btn-primary" data-lead-action="edit">Edit Lead</button></div>
    </div>`;
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    wrap.querySelector('[data-lead-action="back"]').focus();
    wrap.addEventListener('click', (event) => {
      const action = event.target.closest('[data-lead-action]')?.dataset.leadAction;
      if (action === 'back') (onClose || closeDrawer)();
      if (action === 'edit') openForm('leads', id);
      if (action === 'cancel') cancelLead(id);
      const link = event.target.closest('[data-detail-entity]');
      if (link) openDetailRecord(link.dataset.detailEntity, link.dataset.detailId, () => openLeadDetails(id, onClose));
    });
    wrap.addEventListener('keydown', (event) => { if (event.key === 'Escape') (onClose || closeDrawer)(); });
  }

  function downloadJobSummary(job) {
    const ascii = (value) => String(value ?? '').normalize('NFKD').replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[^ -~]/g, '?');
    const escaped = (value) => ascii(value).replace(/[\\()]/g, (ch) => '\\' + ch);
    const money = (value) => (Number(value) || 0).toFixed(2);
    const pages = []; let commands = [], y = 0;
    const text = (value, x, baseline, size = 9, bold = false, right = false) => {
      const str = ascii(value), pos = right ? x - str.length * size * (bold ? .55 : .49) : x;
      commands.push('BT /F' + (bold ? '2' : '1') + ' ' + size + ' Tf ' + pos.toFixed(1) + ' ' + baseline.toFixed(1) + ' Td (' + escaped(str) + ') Tj ET\n');
    };
    const line = (x1, y1, x2, y2) => commands.push('0.7 w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S\n');
    const box = (x, bottom, width, height, shade = false) => {
      if (shade) commands.push('0.91 g ' + x + ' ' + bottom + ' ' + width + ' ' + height + ' re f 0 g\n');
      commands.push('0.7 w ' + x + ' ' + bottom + ' ' + width + ' ' + height + ' re S\n');
    };
    const page = () => {
      commands = [];
      box(25, 25, 792, 545);
      text('JOB SUMMARY', 421 - ('JOB SUMMARY'.length * 15 * .55) / 2, 540, 15, true);
      line(42, 525, 800, 525);
      text('Job No.: ' + (job.no || '-'), 42, 505, 10, true);
      text('Date: ' + fmtDate(job.date), 330, 505, 10);
      text('Lead No.: ' + (job.leadNo || '-'), 560, 505, 10);
      text('Customer: ' + (job.customer || '-'), 42, 486, 10);
      text('Branch: ' + (job.branch || '-'), 330, 486, 10);
      text('Location: ' + (job.site || '-'), 560, 486, 10);
      line(42, 474, 800, 474); y = 458;
    };
    const finish = () => { text('Page ' + (pages.length + 1), 790, 36, 8, false, true); pages.push(commands.join('')); };
    const section = (title, headers, widths, rows) => {
      if (y < 98) { finish(); page(); }
      text(title, 42, y, 11, true); y -= 8;
      const draw = (values, header) => {
        if (y < 67) { finish(); page(); text(title + ' (continued)', 42, y, 10, true); y -= 8; if (!header) draw(headers, true); }
        const height = 22, bottom = y - height;
        box(42, bottom, 758, height, header);
        let x = 42;
        values.forEach((value, index) => {
          if (index) line(x, bottom, x, y);
          const width = widths[index], right = !header && index > 0 && /^(Qty|Rate|Amount|Issue|Return|Balance|Invoice Qty|Total)$/.test(headers[index]);
          const str = ascii(value);
          const max = Math.max(4, Math.floor((width - 12) / 4.2));
          text(str.length > max ? str.slice(0, max - 3) + '...' : str, right ? x + width - 6 : x + 6, bottom + 7, 8, header, right);
          x += width;
        });
        y = bottom;
      };
      draw(headers, true);
      if (rows.length) rows.forEach((row) => draw(row, false));
      else draw(['No records', ...headers.slice(1).map(() => '')], false);
      y -= 16;
    };
    page();
    const tasks = parseSubs(job.subtasks);
    section('Tasks', ['Particular', 'Assigned Date', 'Assignee', 'Complete Date', 'Qty', 'Rate', 'Amount', 'Status'],
      [195, 90, 105, 90, 45, 68, 75, 90],
      tasks.map((task) => [task.task || '', fmtDate(task.assigned), task.assignee || '', fmtDate(task.completed), String(taskQty(task)), money(task.rate), money(taskAmount(task)), subStatus(task)]));
    const totals = new Map();
    all('challans').filter((row) => row.jobNo === job.no || String(row.jobNo || '').startsWith(job.no + ' ')).forEach((challan) => {
      parseLines(challan.lines).forEach((item) => {
        const key = (item.item || '') + '|' + (item.unit || '');
        const row = totals.get(key) || { item: item.item || '', unit: item.unit || '', issue: 0, returned: 0, invoiced: 0 };
        if (challan.materialType === 'Return') row.returned += Number(item.qty) || 0;
        else row.issue += Number(item.qty) || 0;
        totals.set(key, row);
      });
    });
    const invoices = all('invoices').filter((row) => row.status !== 'Cancelled' && (row.jobNo === job.no || String(row.jobNo || '').startsWith(job.no + ' ')));
    invoices.forEach((invoice) => {
      let lines = []; try { lines = JSON.parse(invoice.materialInvoiceLines || '[]'); } catch (e) { /* older record */ }
      if (Array.isArray(lines)) lines.forEach((item) => {
        const row = totals.get((item.item || '') + '|' + (item.unit || ''));
        if (row) row.invoiced += Number(item.qty) || 0;
      });
    });
    section('Material', ['Item', 'Unit', 'Issue', 'Return', 'Balance', 'Invoice Qty'],
      [270, 90, 95, 95, 105, 103],
      [...totals.values()].map((row) => [row.item, row.unit, String(row.issue), String(row.returned), String(row.issue - row.returned), String(row.invoiced)]));
    section('Invoices', ['Invoice No.', 'Date', 'Amount', 'GST %', 'Total'],
      [270, 125, 125, 105, 133],
      invoices.map((invoice) => [invoice.no || '', fmtDate(invoice.date), money(invoice.billAmount), String(invoice.gstRate || '0'), money(invoice.totalAmount === '' || invoice.totalAmount == null ? Number(invoice.billAmount || 0) * (1 + Number(invoice.gstRate || 0) / 100) + Number(invoice.roundOff || 0) : invoice.totalAmount)]));
    finish();
    const objects = [null, null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
    const ids = pages.map(() => {
      const id = objects.length + 1; objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (id + 1) + ' 0 R >>', '');
      return id;
    });
    ids.forEach((id, i) => { const stream = pages[i]; objects[id] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream'; });
    objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[1] = '<< /Type /Pages /Kids [' + ids.map((id) => id + ' 0 R').join(' ') + '] /Count ' + ids.length + ' >>';
    let pdf = '%PDF-1.4\n'; const offsets = [0];
    objects.forEach((object, i) => { offsets.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + object + '\nendobj\n'; });
    const xref = pdf.length; pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
    offsets.slice(1).forEach((offset) => { pdf += String(offset).padStart(10, '0') + ' 00000 n \n'; });
    pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    const link = document.createElement('a'); link.href = url;
    link.download = 'Job_Summary_' + (job.no || 'Job').replace(/[^a-zA-Z0-9-]/g, '_') + '.pdf';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function downloadInvoicePdf(invoice) {
    let orgName = 'MAX DG POWER', orgAddress = '';
    try {
      const settings = await api('org_settings');
      orgName = String(settings?.name || '').trim() || orgName;
      orgAddress = String(settings?.address || '').trim();
    } catch (e) { /* Use the default heading when settings are unavailable. */ }
    const customerKey = String(invoice.customer || '').trim().toLowerCase();
    const customer = all('customers').find((r) => [r.id, r.name, r.billingName].some((v) => String(v || '').trim().toLowerCase() === customerKey));
    const ascii = (value) => String(value ?? '').normalize('NFKD').replace(/₹/g, 'Rs.').replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[^\x20-\x7E]/g, '?');
    const escapePdf = (value) => ascii(value).replace(/[\\()]/g, (ch) => '\\' + ch);
    const money = (value) => (Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rentalPdf = invoice.source === 'Rental';
    const words = (value) => {
      const units = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
      const tens = ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
      const small = (n) => n < 20 ? units[n] : tens[Math.floor(n / 10)] + (n % 10 ? ' ' + units[n % 10] : '');
      const part = (n) => n >= 100 ? units[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + small(n % 100) : '') : small(n);
      let n = Math.floor(Math.abs(Number(value) || 0)), out = [];
      for (const [size, label] of [[10000000,'Crore'],[100000,'Lakh'],[1000,'Thousand']]) {
        if (n >= size) { out.push(part(Math.floor(n / size)) + ' ' + label); n %= size; }
      }
      if (n || !out.length) out.push(part(n));
      const paise = Math.round((Math.abs(Number(value) || 0) % 1) * 100);
      return 'Rupees ' + out.join(' ') + (paise ? ' and ' + part(paise) + ' Paise' : '') + ' Only';
    };
    const pages = [];
    let commands = [], y = 0;
    const text = (value, x, baseline, size = 10, bold = false, align = 'left') => {
      const str = ascii(value);
      const upper = bold ? [722,667,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611] : [667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611];
      const lower = bold ? [556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500] : [556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500];
      const punctuation = { ' ':278, '.':278, ',':278, ':':278, ';':278, '-':333, '/':278, '(':333, ')':333, '&':667, '@':1015, '%':889, '#':556, '?':556, '+':584, '=':584 };
      const width = [...str].reduce((total, char) => {
        const code = char.charCodeAt(0);
        return total + (code >= 65 && code <= 90 ? upper[code - 65] : code >= 97 && code <= 122 ? lower[code - 97] : code >= 48 && code <= 57 ? 556 : punctuation[char] || 500);
      }, 0) * size / 1000;
      const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
      commands.push('BT /F' + (bold ? '2' : '1') + ' ' + size + ' Tf ' + left.toFixed(1) + ' ' + baseline.toFixed(1) + ' Td (' + escapePdf(str) + ') Tj ET\n');
    };
    const line = (x1, y1, x2, y2, width = 0.8) => { commands.push(width + ' w ' + x1 + ' ' + y1 + ' m ' + x2 + ' ' + y2 + ' l S\n'); };
    const box = (x, bottom, width, height) => { commands.push('0.8 w ' + x + ' ' + bottom + ' ' + width + ' ' + height + ' re S\n'); };
    const left = 40, right = 555, columns = rentalPdf ? [75, 225, 260, 310, 350, 400, 445, 500] : [75, 225, 260, 315, 375, 419, 485], tableTop = 555;
    const cell = (top, height, dividers = columns) => {
      box(left, top - height, right - left, height);
      dividers.forEach((x) => line(x, top - height, x, top));
    };
    const startPage = () => {
      commands = [];
      text('Invoice No.: ' + (invoice.no || '-'), left, 792, 10);
      text('Date : ' + fmtDate(invoice.date), right, 792, 10, false, 'right');
      text(orgName, 297.5, 750, Math.min(12, 480 / Math.max(1, ascii(orgName).length * .55)), true, 'center');
      const orgLines = ascii(orgAddress).split(/\n|,\s*/).filter(Boolean).slice(0, 3);
      orgLines.forEach((row, i) => text(row.trim(), 297.5, 735 - i * 12, 9, false, 'center'));
      text('Tax Invoice', 297.5, 690, 15, true, 'center');
      const name = String(customer?.billingName || '').trim() || customer?.name || invoice.customer || '-';
      text(ascii(name).slice(0, 66), 297.5, 657, 12, true, 'center');
      const address = String(customer?.billingAddress || '').trim() || customer?.address || '';
      const chunks = String(address).split(/\r?\n/).flatMap((part) => ascii(part).match(/.{1,80}(?:\s|$)|.{1,80}/g) || []);
      chunks.slice(0, 3).forEach((row, i) => text(row.trim(), 297.5, 640 - i * 14, 9, false, 'center'));
      if (customer?.gstin) text('GSTIN/UIN: ' + customer.gstin, 297.5, 593, 9, false, 'center');
      cell(tableTop, 25);
      (rentalPdf ? [['Sl No.',57],['Particulars',150],['Qty',242],['Rate',285],['Days',330],['Amount',375],['GST %',423],['GST Amount',472],['Total',528]] : [['Sl No.',57],['Particulars',150],['Qty',242],['Rate',287],['Amount',345],['GST %',397],['GST Amount',452],['Total',520]])
        .forEach(([label, x]) => text(label, x, tableTop - 17, 7.2, true, 'center'));
      y = tableTop - 25;
    };
    const finishPage = () => {
      text('This is a Computer Generated Invoice', 297.5, 57, 9, false, 'center');
      text('Page ' + (pages.length + 1), right, 38, 8, false, 'right');
      pages.push(commands.join(''));
    };
    let serial = 0;
    const itemRow = (particular, qty, rate, amount, gstRate, gstAmount, days = '') => {
      if (y < 205) { finishPage(); startPage(); }
      cell(y, 24);
      const tax = gstAmount == null ? Math.round(amount * gstRate) / 100 : gstAmount;
      text(String(++serial), 57, y - 16, 8, false, 'center');
      const label = ascii(particular);
      text(label.length > 29 ? label.slice(0, 26) + '...' : label, 81, y - 16, 8);
      if (rentalPdf) {
        text(String(qty), 254, y - 16, 8, false, 'right');
        text(money(rate), 304, y - 16, 8, false, 'right');
        text(days === '' || days == null ? '' : Number(days).toLocaleString('en-IN', { maximumFractionDigits: 0 }), 342, y - 16, 8, false, 'right');
        text(money(amount), 394, y - 16, 8, false, 'right');
        text(gstRate + '%', 438, y - 16, 8, false, 'right');
        text(money(tax), 493, y - 16, 8, false, 'right');
        text(money(amount + tax), 550, y - 16, 8, false, 'right');
      } else {
        text(String(qty), 254, y - 16, 8, false, 'right');
        text(money(rate), 310, y - 16, 8, false, 'right');
        text(money(amount), 370, y - 16, 8, false, 'right');
        text(gstRate + '%', 414, y - 16, 8, false, 'right');
        text(money(tax), 480, y - 16, 8, false, 'right');
        text(money(amount + tax), 550, y - 16, 8, false, 'right');
      }
      y -= 24;
    };
    startPage();
    let tasks = [];
    try { tasks = JSON.parse(invoice.selectedItems || '[]'); } catch (e) { /* older invoice */ }
    if (!Array.isArray(tasks)) tasks = [];
    tasks.forEach((task) => {
      const amount = taskAmount(task), gstRate = Number(task.gstRate ?? (invoice.gstRate || (invoice.source === 'Service' ? 18 : 0)));
      itemRow(task.task || 'Task', taskQty(task), Number(task.rate) || 0, amount, gstRate);
    });
    let materials = [];
    try { materials = JSON.parse(invoice.materialInvoiceLines || '[]'); } catch (e) { /* older invoice */ }
    if (!Array.isArray(materials)) materials = [];
    materials.forEach((material) => {
      const qty = Number(material.qty) || 0, rate = Number(material.rate) || 0;
      const amount = Number(material.amount) || qty * rate * (Number(material.days) || 1);
      itemRow(material.item || 'Material', qty, rate, amount, Number(material.gstRate ?? (invoice.gstRate || (invoice.source === 'Service' ? 18 : 0))), undefined, material.days || '');
    });
    const amount = Number(invoice.billAmount) || 0;
    const rate = Number(invoice.gstRate) || 0;
    const gst = invoice.gstAmount === '' || invoice.gstAmount == null ? Math.round(amount * rate) / 100 : Number(invoice.gstAmount);
    const roundOff = invoice.roundOff === '' || invoice.roundOff == null ? 0 : Number(invoice.roundOff);
    const total = invoice.totalAmount === '' || invoice.totalAmount == null ? amount + gst + roundOff : Number(invoice.totalAmount);
    if (!serial && amount) itemRow('Invoice amount', 1, amount, amount, rate, gst);
    if (y < 185) { finishPage(); startPage(); }
    const totalsRows = [['Taxable Amount',amount],['GST Amount',gst]];
    if (Number.isFinite(roundOff) && Math.abs(roundOff) >= 0.005) totalsRows.push(['Round Off',roundOff]);
    totalsRows.push(['Grand Total',total]);
    totalsRows.forEach(([label, value]) => {
      cell(y, 23, [485]);
      text(label, 479, y - 16, label === 'Grand Total' ? 10 : 9, true, 'right');
      text(money(value), 550, y - 16, label === 'Grand Total' ? 10 : 9, label === 'Grand Total', 'right');
      y -= 23;
    });
    y -= 24;
    text('Amount in Words: ' + words(total), left, y, 9);
    finishPage();
    const objects = [null, null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
    const ids = pages.map(() => {
      const page = objects.length + 1, content = page + 1;
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + content + ' 0 R >>');
      objects.push('');
      return { page, content };
    });
    ids.forEach((entry, index) => {
      const stream = pages[index];
      objects[entry.content - 1] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream';
    });
    objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[1] = '<< /Type /Pages /Kids [' + ids.map((entry) => entry.page + ' 0 R').join(' ') + '] /Count ' + ids.length + ' >>';
    let pdf = '%PDF-1.4\n'; const offsets = [0];
    objects.forEach((object, index) => { offsets.push(pdf.length); pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'; });
    const xref = pdf.length;
    pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
    offsets.slice(1).forEach((offset) => { pdf += String(offset).padStart(10, '0') + ' 00000 n \n'; });
    pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url; link.download = (invoice.no || 'Invoice').replace(/[^a-zA-Z0-9-]/g, '_') + '.pdf';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function openForm(ent, id, seed, note, readOnly, onClose, titleOverride) {
    let cfg = E[ent]; const rec = id != null && id !== '' ? all(ent).find((r) => String(r.id) === String(id)) : null;
    const showLoginFields = ent === 'users' && !readOnly && ME?.role === 'admin';
    const amcAction = ent === 'amcContracts' && rec
      ? `<button type="button" class="btn ${rec.status === 'Inactive' ? '' : 'btn-danger'}" data-act="toggle-amc">${rec.status === 'Inactive' ? 'Reactivate AMC' : 'Mark Inactive'}</button>` : '';
    const currentLogin = rec && showLoginFields ? (staffLogins[rec.id] || '') : '';
    const amcCompletion = ent === 'amcContracts' && rec ? parseLines(rec.completedVisits).at(-1) : null;
    const showJobDetails = readOnly && rec && ent !== 'amcContracts' && JOB_RECORDS[ent];
    const linkedLead = showJobDetails && (byNoPrefix('leads', rec.leadNo)
      || (!rec.leadNo && all('leads').find((lead) => matchesNo(lead.jobNo, rec.no))));
    const data = rec ? { ...rec } : { ...(seed || {}) };
    // Keep the Service quote choice available in its lead form and default existing records to No.
    if (ent === 'leads' && ['Service', 'Rental'].includes(data.type)) { if (data.quoteRequired == null || data.quoteRequired === '') data.quoteRequired = 'No'; cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'quoteRequired' ? { ...f, showIf: { k: 'type', v: data.type } } : f) }; } 
    if (ent === 'leads' && data.type === 'Trading') cfg = { ...cfg, fields: cfg.fields.filter((f) => f.k !== 'followUpRemarks') };
    if (ent === 'leads' && !rec && !data.type) {
      cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'type' ? { ...f, placeholder: 'Select lead type' } : f) };
    }
    if (['challans', 'invoices'].includes(ent)) {
      const jobEntity = jobDocumentEntity(ent, data);
      cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'jobNo' ? { ...f, ref: jobEntity } : f) };
    }
    if (ent === 'invoices' && data.source === 'Service') cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'gstRate' ? { ...f, hidden: true, req: false } : f.k === 'billAmount' ? { ...f, l: 'Total Taxable Amount (₹)', readOnly: true } : f.k === 'gstAmount' ? { ...f, l: 'Total GST Amount (₹)' } : f.k === 'totalAmount' ? { ...f, l: 'Grand Total (₹)' } : f) };
    if (ent === 'invoices' && data.source === 'Rental') { cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'jobNo' ? { ...f, l: 'Lead No.' } : f.k === 'rentalMaterialSummary' ? { ...f, hidden: false, l: '' } : f.k === 'jobInfo' ? { ...f, hidden: true } : f.k === 'gstRate' ? { ...f, hidden: true, req: false } : f.k === 'billAmount' ? { ...f, l: 'Taxable Amount', readOnly: true } : f.k === 'gstAmount' ? { ...f, l: 'GST Amount' } : f.k === 'totalAmount' ? { ...f, l: 'Grand Total' } : f) }; }
    if (ent === 'challans' && data.type === 'Rental') cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'jobNo' ? { ...f, l: 'Lead No.' } : f.k === 'lines' ? { ...f, itemEntity: 'rentalItems', autoUnit: true, noItemAdd: true, rentalReturn: data.materialType === 'Return', requiredCols: data.materialType === 'Issue' ? ['item', 'qty', 'rate', 'days', 'unit'] : ['item', 'qty', 'unit'], l: 'Rental Items', cols: data.materialType === 'Issue' ? [
      ...f.cols.filter((col) => col.k === 'item' || col.k === 'qty').map((col) => col.k === 'item' ? { ...col, l: 'Rental Item' } : col),
      { k: 'rate', l: 'Rate', t: 'number', w: 1.4 }, { k: 'days', l: 'No of Days', t: 'number', w: 1.2 }, { k: 'amount', l: 'Amount', t: 'computed', w: 1.6 },
      ...f.cols.filter((col) => col.k === 'unit' || col.k === 'remarks')
    ] : [
      ...f.cols.filter((col) => col.k === 'item').map((col) => ({ ...col, l: 'Rental Item' })),
      { k: 'issueQty', l: 'Issue Qty', t: 'display', w: 1 },
      ...f.cols.filter((col) => col.k === 'qty').map((col) => ({ ...col, l: 'Return Qty' })),
      { k: 'rate', l: 'Rate', t: 'display', w: 1.1 },
      { k: 'days', l: 'No of Days', t: 'display', w: 1.1 },
      { k: 'amount', l: 'Amount', t: 'display', format: 'money', w: 1.4 },
      ...f.cols.filter((col) => col.k === 'unit' || col.k === 'remarks')
    ] } : f) };
    if (ent === 'challans' && data.type === 'Rental' && data.materialType === 'Return') {
      cfg = { ...cfg, fields: cfg.fields.filter((f) => f.k !== 'rentalReturnInfo') };
    }
    if (ent === 'challans' && rec && data.type === 'Rental' && data.materialType === 'Issue' && rec.status !== 'Cancelled') {
      cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'lines' ? {
        ...f,
        minQtyFor: (line) => rentalReturnedQtyForIssue(rec, line.item, line.unit),
        cols: f.cols.map((col) => col.k === 'qty' ? { ...col, minFor: (line) => line.item ? rentalReturnedQtyForIssue(rec, line.item, line.unit) : 0 } : col),
      } : f) };
    }
    if (ent === 'challans' && data.type === 'Rental' && data.materialType === 'Issue') {
      if (!data.issueBy) data.issueBy = ME?.name || ME?.username || '';
      cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'date' ? { ...f, req: true } : f.k === 'issueBy' ? { ...f, hidden: false } : f) };
    }
    if (ent === 'amcContracts' && !rec && data.customer) {
      const customer = all('customers').find((entry) => entry.name === data.customer);
      if (customer) Object.assign(data, { phone: customer.phone, address: customer.address });
    }
    if (!rec) cfg.fields.forEach((f) => { if (data[f.k] == null && f.def != null) data[f.k] = typeof f.def === 'function' ? f.def() : f.def; });
    if (ent === 'challans' && data.type === 'Service') cfg = { ...cfg, fields: cfg.fields.filter((f) => !['dispatch', 'cnNo'].includes(f.k)) };
    if (ent === 'invoices' && ['Service', 'Material'].includes(data.source || 'Service')) {
      cfg = { ...cfg, fields: cfg.fields.map((f) => f.k === 'billAmount' ? { ...f, readOnly: true } : f) };
    }
    closeDrawer(); cur = data;
    if (ent === 'invoices') cur.invoiceReadOnly = !!readOnly;
    const formTitle = (titleOverride ? String(titleOverride).replace(/^(New\s+)+/, '') : titleOverride) || (ent === 'challans' && data.type === 'Service' ? (data.materialType === 'Return' ? 'Material Return' : 'Material Issue') : '');
    const wrap = document.createElement('div'); wrap.className = 'overlay'; wrap.id = 'overlay';
    const size = cfg.fields.filter((f) => !f.hidden).length > 8 ? 'lg' : 'md';
    wrap.innerHTML = `<div class="drawer ${size}${readOnly ? ' ro' : ''}" role="dialog" aria-modal="true" aria-labelledby="dh">
      <div class="drawer-h"><div><h2 id="dh">${formTitle ? (rec ? (readOnly ? 'View ' : '') + formTitle : 'New ' + formTitle) : (rec ? (readOnly ? 'View ' : '') + esc(cfg.one) : 'New ' + esc(cfg.one))}</h2>${rec && rec.no ? `<span class="docno">${esc(rec.no)}${rec.jobNo ? ' · Job ' + esc(rec.jobNo) : ''}${rec.invoiceNo ? ' · Invoice ' + esc(rec.invoiceNo) : ''}${rec.challanNo ? ' · Challan ' + esc(rec.challanNo) : ''}</span>` : ''}</div>
      ${ent === 'serviceJobs' && rec && readOnly ? '<button class="btn job-summary-download" type="button" data-act="download-job-summary" aria-label="Download Job Summary" title="Download Job Summary"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/></svg>Download Job Summary</button>' : ''}${ent === 'invoices' && rec && readOnly ? '<button class="ib" type="button" data-act="download-invoice" aria-label="Download invoice PDF" title="Download invoice PDF" style="margin-left:auto;margin-right:12px;padding:8px"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M4 17v3h16v-3"/></svg></button>' : ''}<button class="x" type="button" aria-label="Close" data-act="close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#334155" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
      <form class="drawer-b" id="frm" novalidate>${note ? `<p class="fld wide hint" style="margin:0;background:#FEF3C7;color:#92400E;padding:10px 12px;border-radius:10px">${esc(note)}</p>` : ''}
        ${cfg.fields.filter((f) => !f.hidden && (!f.viewOnly || readOnly) && !(showJobDetails && f.k === 'dcInfo') && !(ent === 'invoices' && f.k === 'remarks') && !(ent === 'serviceJobs' && readOnly && f.k === 'status')).map((f) => `<div class="fld${f.wide ? ' wide' : ''}"${f.showIf ? ` data-showif="${f.showIf.k}=${esc(f.showIf.v)}"${String(data[f.showIf.k]) === f.showIf.v ? '' : ' hidden'}` : ''}>${f.l ? `<label for="f_${f.k}">${esc(f.l)}${f.req ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>` : ''}${input(f, data[f.k], !readOnly)}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</div>`).join('')}
        ${showLoginFields ? `<div class="fld"><label for="staff-login-id">Login ID</label>
          <input id="staff-login-id" type="text" value="${esc(currentLogin)}" maxlength="60" autocomplete="off" spellcheck="false" autocapitalize="none"></div>
        <div class="fld"><label for="staff-login-password">Password</label>
          <input id="staff-login-password" type="password" autocomplete="new-password">
          <span class="hint">${currentLogin ? 'Leave blank to keep the current password.' : rec ? 'Enter a new password to create a login, or the current password to link an existing login.' : 'Leave both fields blank to add an employee without a login.'}</span></div>` : ''}
        ${ent === 'amcContracts' && rec ? `<section class="fld wide lead-panel">
          <dl class="lead-field-grid"><div><dt>Last Update Date</dt><dd>${amcCompletion?.completedDate ? amcDateLabel(amcCompletion.completedDate) : '—'}</dd></div>
          <div><dt>Updated By</dt><dd>${esc(amcCompletion?.updatedBy || '—')}</dd></div></dl>
          ${amcCompletion && readOnly ? '<button type="button" class="btn btn-sm" data-act="undo-amc">Undo Completion</button>' : ''}
        </section>` : ''}
        ${showJobDetails ? `<section class="fld wide lead-panel">
          
          ${jobDetailSections(ent, rec, !cfg.fields.some((f) => ['subtasks', 'items', 'dgUnit'].includes(f.k)))}
        </section>` : ''}
      </form>
      <div class="drawer-f">${amcAction}${readOnly ? `<span class="sp"></span><button class="btn" type="button" data-act="close">${onClose ? '← Back' : 'Close'}</button>${ent === 'invoices' && rec?.status === 'Cancelled' ? '' : '<button class="btn btn-primary" type="button" data-act="toedit">Edit</button>'}` : `${rec && !cfg.noDelete && !(ent === 'invoices' && ['Service', 'Material'].includes(rec.source)) && !(ent === 'challans' && rec.type === 'Rental' && rec.materialType === 'Issue' && rentalIssueHasReturns(rec)) ? `<button class="btn btn-danger" type="button" data-act="del">Delete</button>` : ''}${ent === 'leads' && canShowCancelLead(rec) ? '<button type="button" class="btn btn-danger" data-act="cancel-lead">Cancel Lead</button>' : ''}${ent === 'leads' && canCancelLead(rec) && rec.type !== 'Service' && rec.type !== 'AMC' && rec.type !== 'Rental' && rec.status !== 'Won' && rec.status !== 'Lost' ? `<button class="btn" type="button" data-act="convert">Convert to ${esc(rec.type || 'Service')} job</button>` : ''}<span class="sp"></span>
        <button class="btn" type="button" data-act="close">Cancel</button><button class="btn btn-primary" type="submit" form="frm">Save</button>`}</div></div>`;
    document.body.appendChild(wrap); document.body.style.overflow = 'hidden';
    let manualRoundOff = !!(rec && rec.roundOff !== '' && rec.roundOff != null);
    const refreshInvoiceTotals = () => {
      if (ent !== 'invoices') return;
      const amountField = wrap.querySelector('#f_billAmount');
      const gstField = wrap.querySelector('#f_gstAmount');
      const totalField = wrap.querySelector('#f_totalAmount');
      const roundOffField = wrap.querySelector('#f_roundOff');
      const gstRateField = wrap.querySelector('#f_gstRate');
      if (!amountField || !gstField || !totalField || (cur.source !== 'Service' && cur.source !== 'Rental' && !gstRateField)) return;
      if (cur.source === 'Service' && !readOnly) {
        const tasks = parseSubs(cur.selectedItems || '[]');
        const taskAmountTotal = tasks.reduce((sum, task) => sum + taskAmount(task), 0);
        const taskGst = tasks.reduce((sum, task) => sum + Math.round(taskAmount(task) * (Number(task.gstRate ?? cur.gstRate ?? 18) || 0)) / 100, 0);
        let materialAmount = 0, materialGst = 0;
        wrap.querySelectorAll('.material-invoice-qty').forEach((qtyInput) => {
          const row = qtyInput.closest('tr');
          const amount = Math.round((Number(qtyInput.value) || 0) * (Number(row.querySelector('.material-invoice-rate')?.value) || 0) * 100) / 100;
          const rate = Number(row.querySelector('.material-invoice-gst')?.value ?? cur.gstRate ?? 18);
          const gst = Math.round(amount * rate) / 100;
          materialAmount += amount; materialGst += gst;
          row.querySelector('.material-invoice-amount').textContent = amount.toFixed(2);
          row.querySelector('.material-invoice-gst-amount').textContent = gst.toFixed(2);
          row.querySelector('.material-invoice-total').textContent = (amount + gst).toFixed(2);
        });
        amountField.value = (Math.round((taskAmountTotal + materialAmount) * 100) / 100).toFixed(2);
        gstField.value = (Math.round((taskGst + materialGst) * 100) / 100).toFixed(2);
      } else if (cur.source === 'Rental') {
        let materialAmount = 0, materialGst = 0;
        wrap.querySelectorAll('.material-invoice-qty').forEach((qtyInput) => {
          const row = qtyInput.closest('tr');
          const amount = Math.round((Number(qtyInput.value) || 0) * (Number(row.querySelector('.material-invoice-rate')?.value) || 0) * (Number(row.querySelector('.material-invoice-days')?.value) || 1) * 100) / 100;
          const rate = Number(row.querySelector('.material-invoice-gst')?.value ?? cur.gstRate ?? 18);
          const gst = Math.round(amount * rate) / 100;
          materialAmount += amount; materialGst += gst;
          row.querySelector('.material-invoice-amount').textContent = amount.toFixed(2);
          row.querySelector('.material-invoice-gst-amount').textContent = gst.toFixed(2);
          row.querySelector('.material-invoice-total').textContent = (amount + gst).toFixed(2);
        });
        amountField.value = materialAmount.toFixed(2);
        gstField.value = materialGst.toFixed(2);
      } else {
        if (amountField.readOnly && !readOnly) {
          let selected = [];
          try { selected = JSON.parse(cur.selectedItems || '[]'); } catch (e) { /* legacy record */ }
          const taskTotal = Array.isArray(selected) ? selected.reduce((sum, task) => sum + taskAmount(task), 0) : 0;
          const materialAmount = [...wrap.querySelectorAll('.material-invoice-qty')].reduce((sum, qty) => {
            const rate = qty.closest('tr').querySelector('.material-invoice-rate');
            return sum + (Number(qty.value) || 0) * (Number(rate?.value) || 0) * (Number(qty.closest('tr').querySelector('.material-invoice-days')?.value) || 1);
          }, 0);
          const hasLines = Array.isArray(selected) && selected.length || wrap.querySelectorAll('.material-invoice-qty').length;
          if (hasLines || !rec) amountField.value = (Math.round((taskTotal + materialAmount) * 100) / 100).toFixed(2);
        }
        const amount = Number(amountField.value) || 0;
        const rate = Number(gstRateField.value) || 0;
        gstField.value = (Math.round(amount * rate) / 100).toFixed(2);
      }
      const subtotal = Math.round(((Number(amountField.value) || 0) + (Number(gstField.value) || 0)) * 100) / 100;
      if (roundOffField && !manualRoundOff) roundOffField.value = (Math.round(subtotal) - subtotal).toFixed(2);
      totalField.value = (Math.round((subtotal + (Number(roundOffField?.value) || 0)) * 100) / 100).toFixed(2);
    };
    if (ent === 'invoices' && !readOnly) refreshInvoiceTotals();
    if (ent === 'invoices' && readOnly && (!data.gstAmount || !data.totalAmount)) refreshInvoiceTotals();
    if (ent === 'challans' && data.type === 'Service') {
      const jobSelect = wrap.querySelector('#f_jobNo');
      if (jobSelect) {
        const history = document.createElement('div');
        history.className = 'material-history';
        const renderHistory = () => {
          const selected = jobSelect.value;
          const job = all('serviceJobs').find((r) => r.no === selected || E.serviceJobs.label(r) === selected);
          const issues = job ? all('challans').filter((c) => c.materialType !== 'Return' && (c.jobNo === job.no || c.jobNo === E.serviceJobs.label(job) || String(c.jobNo || '').startsWith(job.no + ' '))) : [];
          const totals = new Map();
          issues.forEach((c) => {
            const isIssue = c.materialType !== 'Return';
            const items = parseLines(c.lines);
            const lines = items.length ? items : [{ item: c.items || '—', qty: 0, unit: '' }];
            lines.forEach((x) => {
              const item = x.item || '—';
              const unit = x.unit || '';
              const key = item + '|' + unit;
              const row = totals.get(key) || { item, unit, issue: 0, returned: 0 };
              const qty = Number(x.qty) || 0;
              if (isIssue) row.issue += qty; else row.returned += qty;
              totals.set(key, row);
            });
          });
          const rows = [...totals.values()].map((row) => '<tr><td>' + esc(row.item) + '</td><td>' + esc(row.unit || '—') + '</td><td>' + esc(String(row.issue)) + '</td><td>' + esc(String(row.issue)) + '</td><td>' + esc(String(row.returned)) + '</td><td>' + esc(String(row.issue - row.returned)) + '</td></tr>').join('');
          history.innerHTML = issues.length ? '<h3>Materials</h3><div class="tbl-wrap material-history-table"><table class="cards"><thead><tr><th>Item</th><th>Unit</th><th>Qty</th><th>Issue</th><th>Return</th><th>Balance</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<h3>Materials</h3><p class="hint">No materials against this Job.</p>';
        };
        wrap.querySelector('#f_customer')?.closest('.fld')?.insertAdjacentElement('afterend', history);
        renderHistory();
        jobSelect.addEventListener('change', renderHistory);
      }
    }
    const first = wrap.querySelector('input,select,textarea'); if (first) first.focus();
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) return (onClose || closeDrawer)();
      const linked = e.target.closest('[data-detail-entity]');
      if (linked) return openDetailRecord(linked.dataset.detailEntity, linked.dataset.detailId, () => openDetailRecord(ent, id, onClose));
      const pv = e.target.closest('[data-photo]'); if (pv) { const list = JSON.parse(pv.closest('.s-photo-cell').querySelector('.s-photos').value); return viewPhoto(list[+pv.dataset.photo]); }
      const pd = e.target.closest('[data-photodel]'); if (pd) { const cell = pd.closest('.s-photo-cell'); const list = JSON.parse(cell.querySelector('.s-photos').value); list.splice(+pd.dataset.photodel, 1); setRowPhotos(cell, list); return; }
      const ia = e.target.closest('[data-itemadd]');
      if (ia) { const row = ia.closest('.subrow'); const entity = ia.dataset.itemEntity || 'items'; return quickAdd(entity, (it) => {
        const lab = E[entity].label(it);
        wrap.querySelectorAll('select.l-item').forEach((sel) => { const cur = sel.closest('.subrow') === row ? lab : sel.value; sel.innerHTML = itemOptions(cur, entity); sel.value = cur; });
        const u = row.querySelector('.l-unit'); if (u && it.uom) u.value = it.uom; row.querySelector('.l-qty') && row.querySelector('.l-qty').focus();
      }); }
      const ln = e.target.closest('[data-line]');
      if (ln) { if (ln.dataset.line === 'add') { const f = cfg.fields.find((x) => x.k === ln.dataset.field); const box = ln.closest('.subs'); const l = box && box.querySelector('.sublist'); if (!f || !l) return; l.querySelectorAll('.order-add-item').forEach((b) => b.remove()); l.insertAdjacentHTML('beforeend', lineRow(f, {}, !!f.orderItems)); l.lastElementChild.querySelector('input,select,textarea').focus(); } else { ln.closest('.subrow').remove(); } if (ent === 'counterSales') refreshOrderTotals(wrap); if (ent === 'challans' && data.type === 'Rental' && data.materialType === 'Issue') refreshRentalIssueAmounts(wrap); return; }
      const sub = e.target.closest('[data-sub]');
      if (sub) { if (sub.dataset.sub === 'add') { const l = sub.parentElement.querySelector('.sublist'); l.insertAdjacentHTML('beforeend', subRow({})); l.lastElementChild.querySelector('.s-task').focus(); } else { const row = sub.closest('.subrow'); if (row.classList.contains('task-billed')) { toast('This task has been invoiced and cannot be deleted.'); return; } const name = row.querySelector('.s-task').value; if (!name || window.confirm(`Delete job item "${name}"?`)) { row.remove(); toast('Job item removed — tap Save to keep the change'); } } return; }
      const plus = e.target.closest('[data-qa]');
      if (plus) return quickAdd(plus.dataset.qa, (newRec) => {
        const label = E[plus.dataset.qa].label(newRec);
        cfg.fields.filter((f) => f.ref === plus.dataset.qa && !f.hidden).forEach((f) => {
          const el = $('#f_' + f.k);
          if (f.t === 'multiref') { const picked = [...el.querySelectorAll('input:checked')].map((c) => c.value); if (f.k === plus.dataset.for) picked.push(label); el.innerHTML = multiHtml(f, picked.join(', ')); return; }
          const cur = f.k === plus.dataset.for ? label : el.value; el.innerHTML = refOptionsHtml(f, cur); el.value = cur;
        });
        const el = $('#f_' + plus.dataset.for); el.closest('.fld').classList.remove('err'); if (el.tagName === 'SELECT') el.focus();
        if (plus.dataset.qa === 'customers') fillFromCustomer(el.value);
      });
      const a = e.target.closest('[data-act]'); if (!a) return;
      if (a.dataset.act === 'download-invoice' && rec) return downloadInvoicePdf(rec);
      if (a.dataset.act === 'download-job-summary' && rec) return downloadJobSummary(rec);
      if (a.dataset.act === 'close') (onClose || closeDrawer)();
      if (a.dataset.act === 'undo-amc') {
        const latest = all('amcContracts').find((row) => row.id === rec.id);
        if (latest && undoAmcCompletion(latest, amcCompletion.scheduledDate)) {
          route();
          openForm(ent, id, null, null, true, onClose);
        }
        return;
      }
      if (a.dataset.act === 'toggle-amc') {
        const reactivating = rec.status === 'Inactive';
        if (reactivating && !rec.nextDate) {
          toast('Save a Next AMC Date before reactivating.');
          return;
        }
        const prompt = reactivating ? `Reactivate AMC with next date ${amcDateLabel(rec.nextDate)}?` : 'Mark this AMC inactive?';
        if (window.confirm(prompt)) {
          update(ent, rec.id, { status: reactivating ? 'Active' : 'Inactive' });
          closeDrawer();
          route();
          toast(reactivating ? 'AMC reactivated' : 'AMC marked inactive');
        }
        return;
      }
      if (a.dataset.act === 'cancel-lead') cancelLead(rec?.id);
      if (a.dataset.act === 'del' && !cfg.noDelete) {
        if (ent === 'challans' && rec?.type === 'Rental' && rec.materialType === 'Issue' && rentalIssueHasReturns(rec)) return toast('This issue cannot be deleted because material has already been returned.');
        if (ent === 'counterSales' && rec) {
          const invoice = all('invoices').find((entry) => entry.source === 'Trading' && entry.status !== 'Cancelled' && matchesNo(entry.jobNo, rec.no));
          if (invoice) return toast('Cancel invoice ' + invoice.no + ' before deleting this order');
          if (tradingDispatchEntries(rec).length) return toast('Delete all dispatches before deleting this order');
        }
        if (confirmDel(cfg.one)) { remove(ent, rec.id); closeDrawer(); toast(`${cfg.one} deleted`); route(); }
      }
      if (a.dataset.act === 'convert') convertLead(rec);
      if (a.dataset.act === 'toedit') openForm(ent, rec.id);
    });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#qa')) (onClose || closeDrawer)(); });
    ['input', 'change'].forEach((ev) => wrap.addEventListener(ev, clearErr));
    if (ent === 'leads') {
      const type = wrap.querySelector('#f_type');
      if (data.type && type) { type.disabled = true; type.classList.add('locked'); }
      const syncTradingFields = () => {
        const trading = type.value === 'Trading';
        const rental = type.value === 'Rental';
        for (const key of ['visitTo', 'chargeable', 'followUpDate']) {
          const field = wrap.querySelector('#f_' + key)?.closest('.fld');
          if (!field) continue;
          const followUp = location.hash.split('?')[0] === '#/trading/followups';
          const assigningRental = rental && location.hash.split('?')[0] === '#/rental/pending-assign';
          field.hidden = key === 'followUpDate' ? !(trading && followUp) : (trading || (rental && (key === 'chargeable' || (key === 'visitTo' && !assigningRental))));
        }
      };
      syncTradingFields();
      wrap.addEventListener('change', (event) => {
        if (event.target === type) syncTradingFields();
      });
    }
    wrap.addEventListener('change', (e) => { if (ent === 'invoices' && e.target.classList.contains('material-invoice-gst')) refreshInvoiceTotals(); });
    wrap.addEventListener('input', (e) => { onGrow(e); if (ent === 'counterSales') refreshOrderTotals(wrap); if (ent === 'challans' && data.type === 'Rental' && data.materialType === 'Issue') refreshRentalIssueAmounts(wrap); if (e.target.classList.contains('material-invoice-qty') || e.target.classList.contains('material-invoice-rate')) { const row = e.target.closest('tr'); const qty = Number(row.querySelector('.material-invoice-qty')?.value) || 0; const rate = Number(row.querySelector('.material-invoice-rate')?.value) || 0; const days = Number(row.querySelector('.material-invoice-days')?.value) || 1; row.querySelector('.material-invoice-amount').textContent = (Math.round(qty * rate * days * 100) / 100).toFixed(2); } if (e.target.closest('[data-invoice-task]') && (e.target.classList.contains('invoice-task-qty') || e.target.classList.contains('invoice-task-rate') || e.target.classList.contains('invoice-task-gst'))) { const row = e.target.closest('[data-invoice-task]'); const tasks = parseSubs(cur.selectedItems || '[]'); const task = tasks[Number(row.dataset.invoiceTask)]; if (task) { task.qty = row.querySelector('.invoice-task-qty').value; task.rate = row.querySelector('.invoice-task-rate').value; task.gstRate = row.querySelector('.invoice-task-gst').value; task.amount = taskAmount(task); cur.selectedItems = JSON.stringify(tasks); const gst = Math.round(task.amount * Number(task.gstRate)) / 100; row.querySelector('.invoice-task-amount').textContent = task.amount.toFixed(2); row.querySelector('.invoice-task-gst-amount').textContent = gst.toFixed(2); row.querySelector('.invoice-task-total').textContent = (task.amount + gst).toFixed(2); } } if (e.target.closest('#f_subtasks .subrow') && (e.target.classList.contains('s-qty') || e.target.classList.contains('s-rate'))) { const row = e.target.closest('.subrow'); row.querySelector('.s-amount').textContent = (Math.round((Number(row.querySelector('.s-rate').value) || 0) * (Number(row.querySelector('.s-qty').value) || 0) * 100) / 100).toFixed(2); } if (ent === 'invoices') { if (e.target.id === 'f_roundOff') manualRoundOff = true; refreshInvoiceTotals(); } }); requestAnimationFrame(() => growAll(wrap));
    applyLocks(ent);
    if (ent === 'counterSales') refreshOrderTotals(wrap);
    if (ent === 'challans' && data.type === 'Rental' && data.materialType === 'Issue') refreshRentalIssueAmounts(wrap);
    if (readOnly) { wrap.querySelectorAll('#frm input, #frm select, #frm textarea').forEach((el) => { el.disabled = true; }); wrap.querySelector('.x').focus(); }
    wrap.addEventListener('change', (e) => {
      if (ent === 'challans' && data.type === 'Rental' && e.target.matches('select.l-item')) {
        const item = all('rentalItems').find((record) => E.rentalItems.label(record) === e.target.value);
        const unit = e.target.closest('.subrow')?.querySelector('.l-unit');
        if (unit) { unit.value = item?.uom || ''; unit.dispatchEvent(new Event('change', { bubbles: true })); }
      }
      if (e.target.id && e.target.id.startsWith('f_')) onLinkChange(ent, e.target.id.slice(2), e.target.value, data);
      if (e.target.id === 'f_jobNo' && $('#f_jobInfo')) $('#f_jobInfo').innerHTML = jobInfoHtml(e.target.value, jobDocumentEntity(ent, data), !readOnly);
      if (ent === 'invoices' && e.target.classList.contains('invoice-task-gst')) e.target.dispatchEvent(new Event('input', { bubbles: true }));
      if (ent === 'invoices') refreshInvoiceTotals();
      if (e.target.id && e.target.id.startsWith('f_')) { const k = e.target.id.slice(2); wrap.querySelectorAll(`[data-showif^="${k}="]`).forEach((fl) => { if (ent === 'leads' && fl.querySelector('#f_followUpDate')) return; const show = fl.dataset.showif.split('=').slice(1).join('=') === e.target.value; fl.hidden = !show; if (show) { const i = fl.querySelector('input,select,textarea'); if (i) setTimeout(() => i.focus(), 0); } }); }
      if (e.target.classList.contains('l-item')) { const it = all('items').find((r) => E.items.label(r) === e.target.value); const u = e.target.closest('.subrow').querySelector('.l-unit'); if (u) u.value = it?.uom || ''; }
    });
    wrap.addEventListener('change', async (e) => {
      if (!e.target.classList.contains('s-file')) return;
      const cell = e.target.closest('.s-photo-cell'); const list = JSON.parse(cell.querySelector('.s-photos').value || '[]');
      const files = [...e.target.files]; const room = MAX_PHOTOS - list.length;
      if (files.length > room) toast(`Only ${MAX_PHOTOS} photos per job item — added the first ${Math.max(room, 0)}`);
      for (const f of files.slice(0, Math.max(room, 0))) { const d = await shrinkPhoto(f); if (d) list.push(d); }
      e.target.value = ''; setRowPhotos(cell, list);
    });
    $('#frm').addEventListener('keydown', enterNext);
    if (ent === 'amcContracts' && !readOnly) {
      const next = $('#f_nextDate');
      let autoValue = '';
      const suggest = () => {
        const date = suggestedAmcDate($('#f_startDate').value, $('#f_periodDays').value);
        if (!next.value || next.value === autoValue) {
          next.value = date;
          autoValue = date;
        }
      };
      $('#f_startDate').addEventListener('change', suggest);
      $('#f_periodDays').addEventListener('input', suggest);
      suggest();
    }
    const custEl = $('#f_customer'); if (custEl) custEl.addEventListener('change', () => fillFromCustomer(custEl.value));
    $('#frm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (ent === 'invoices') refreshInvoiceTotals();
      const vals = await collect(cfg.fields, 'f_', rec); if (!vals) return;
      if (ent === 'invoices') { vals.taxable = vals.billAmount; vals.selectedItems = cur.selectedItems || vals.selectedItems || ''; }
      if (ent === 'invoices' && wrap.querySelector('.material-invoice-qty')) vals.materialInvoiceLines = JSON.stringify([...wrap.querySelectorAll('.material-invoice-qty')].map((el) => ({ item: el.dataset.item, unit: el.dataset.unit || '', qty: el.value, rate: el.closest('tr').querySelector('.material-invoice-rate')?.value || '', days: el.closest('tr').querySelector('.material-invoice-days')?.value || '1', amount: el.closest('tr').querySelector('.material-invoice-amount')?.textContent || '0', gstRate: el.closest('tr').querySelector('.material-invoice-gst')?.value ?? '' })).filter((x) => x.qty !== ''));
      if (ent === 'invoices' && data.source === 'Rental') {
        const rates = parseLines(vals.materialInvoiceLines).map((line) => String(line.gstRate ?? rec?.gstRate ?? '18'));
        vals.gstRate = rates.length && rates.every((rate) => rate === rates[0]) ? rates[0] : '';
        vals.otherCharge = '0';
      }
      if (ent === 'invoices' && data.source === 'Service') {
        const taskRates = parseSubs(vals.selectedItems).map((task) => String(task.gstRate ?? rec?.gstRate ?? '18'));
        const materialRates = parseLines(vals.materialInvoiceLines).map((line) => String(line.gstRate ?? rec?.gstRate ?? '18'));
        const rates = [...taskRates, ...materialRates];
        vals.gstRate = rates.length && rates.every((rate) => rate === rates[0]) ? rates[0] : '';
      }
      if (ent === 'counterSales') {
        vals.branch = all('customers').find((customer) => customer.name === vals.customer)?.branch || '';
        const lines = parseLines(vals.items);
        if (rec) {
          const currentOrder = all('counterSales').find((order) => order.id === rec.id) || rec;
          const previousLines = parseLines(currentOrder.items);
          for (let i = 0; i < previousLines.length; i++) {
            const previous = previousLines[i], dispatched = orderDispatchQty(currentOrder, i, previous);
            if (dispatched <= 0) continue;
            const next = lines[i];
            if (!next || String(next.item || '') !== String(previous.item || '') || String(next.unit || '') !== String(previous.unit || '')) {
              toast('Cannot remove, change or move dispatched item ' + (previous.item || '') + '. Correct or delete its dispatch first.');
              return;
            }
            const qty = Number(next.qty);
            if (!Number.isFinite(qty) || qty < dispatched) {
              toast('Order quantity for ' + (previous.item || 'item') + ' cannot be less than the dispatched quantity of ' + dispatched + '.');
              return;
            }
          }
        }
        const calculated = lines.reduce((sum, line) => sum + (Number(line.qty) || 0) * (Number(line.rate) || 0), 0);
        vals.amount = calculated || (rec ? Number(rec.amount) || 0 : 0);
      }
      if ((cfg.fields.includes(jobLeadField) || ent === 'counterSales') && vals.leadNo) {
        const lead = byNoPrefix('leads', vals.leadNo);
        const previousLead = byNoPrefix('leads', rec?.leadNo);
        if (lead !== previousLead && !canCancelLead(lead)) return toast('Select a lead that does not already have a job.');
      }
      if (cfg.guard) { const msg = cfg.guard({ ...data, ...vals }); if (msg) return toast(msg); }
      if (showLoginFields) {
        const login = wrap.querySelector('#staff-login-id');
        const password = wrap.querySelector('#staff-login-password');
        const username = login.value.trim().toLowerCase();
        if (username !== currentLogin || password.value) {
          if (!username || (!currentLogin && !password.value)) {
            (username ? password : login).focus();
            return toast('Enter both Login ID and Password');
          }
          const save = wrap.querySelector('button[form="frm"]');
          if (save.disabled) return;
          save.disabled = true;
          const staff = rec ? { ...rec, ...vals } : { ...vals, id: uid(), no: '', createdAt: new Date().toISOString() };
          try {
            const result = await api('create_staff_login', { staff, username, password: password.value, edit: Boolean(rec) });
            staffLogins[staff.id] = result.username;
          } catch (error) {
            return toast(error.message);
          } finally {
            save.disabled = false;
          }
          password.value = '';
          if (rec) cache.users = all('users').map((user) => user.id === staff.id ? staff : user);
          else all('users').unshift(staff);
          (synced.users || (synced.users = {}))[staff.id] = JSON.stringify(staff);
          if ($('#overlay') === wrap) closeDrawer();
          toast(rec ? 'Employee login saved' : 'Employee and login created');
          route();
          return;
        }
      }
      if (ent === 'leads' && data.type === 'Rental' && String(vals.visitTo || '').trim() && String(rec?.visitTo || '').trim() !== String(vals.visitTo).trim()) {
        vals.assignDate = today();
        vals.assignBy = ME?.name || ME?.username || '';
      }
      const saved = rec ? update(ent, rec.id, vals) : insert(ent, { ...seed, ...vals });
      const fresh = all(ent).find((r) => r.id === saved.id) || saved;
      if (ent === 'challans' && fresh.type === 'Rental' && fresh.materialType === 'Issue') {
        const syncedToServer = await waitForRecordSave(ent, saved.id);
        if (!syncedToServer) { toast('Rental Issue is still saving. Please wait for the Saved indicator before refreshing.'); return; }
      }
      const newJob = ent === 'leads' && fresh.jobNo && !(rec && rec.jobNo) && fresh.chargeable === 'Yes';
      closeDrawer(); toast(newJob ? `Lead ${fresh.no} saved · Job ${fresh.jobNo} created automatically` : `${cfg.one} ${saved.no || ''} saved`); route();
    });
  }
  function confirmDel(what) { return window.confirm(`Delete this ${what.toLowerCase()}? This cannot be undone.`); }
  function closeDrawer() { const q = $('#qa'); if (q) q.remove(); const o = $('#overlay'); if (o) o.remove(); document.body.style.overflow = ''; }

  function toast(msg) {
    let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; while (box.children.length > 1) box.firstChild.remove(); box.appendChild(t); setTimeout(() => t.remove(), 3600);
  }

  function exportCsv(ent, src) {
    const filt = src ? (ent === 'invoices' ? { source: src } : { type: src }) : null;
    const recs = all(ent).filter((r) => matches(r, filt)); const flds = E[ent].fields.filter((f) => !f.virtual); const keys = ['no'].concat(flds.map((f) => f.k));
    const head = ['No'].concat(flds.map((f) => f.l));
    const line = (arr) => arr.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',');
    const isFile = (k) => (fieldOf(ent, k) || {}).t === 'file';
    const csv = [line(head)].concat(recs.map((r) => line(keys.map((k) => isFile(k) ? (r[k + 'Name'] || (r[k] ? 'Attached' : '')) : (fieldOf(ent, k) || {}).t === 'lines' ? parseLines(r[k]).map((x) => `${x.item} x ${x.qty || ''} ${x.unit || ''}${x.remarks ? ' (' + x.remarks + ')' : ''}`).join('; ') : (fieldOf(ent, k) || {}).t === 'subtasks' ? parseSubs(r[k]).map((t) => `${t.task} [${t.assignee || '-'}] assigned ${t.assigned || '-'} completed ${t.completed || '-'}${t.remarks ? ' (' + t.remarks + ')' : ''}${(t.photos || []).length ? ' [' + t.photos.length + ' photos]' : ''}`).join('; ') : r[k])))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = `${E[ent].one.replace(/\W+/g, '-')}${src ? '-' + src : ''}-${today()}.csv`; a.click();
  }

  // ---------- events & router ----------
  document.addEventListener('click', (e) => {
    const dispatchItems = e.target.closest('[data-dispatch-items]'); if (dispatchItems) return openTradingDispatchItems(dispatchItems.dataset.dispatchItems, dispatchItems.dataset.dispatchItemsMode); const dispatch = e.target.closest('[data-dispatch]'); if (dispatch) return openDispatchForm(dispatch.dataset.dispatch); const materialIssue = e.target.closest('[data-material-issue-job]'); if (materialIssue?.dataset.materialIssueJob) { const job = all('serviceJobs').find((r) => r.id === materialIssue.dataset.materialIssueJob); if (job) return openForm('challans', null, { date: today(), jobNo: E.serviceJobs.label(job), customer: job.customer, type: 'Service', materialType: 'Issue' }, '', false, null, 'Material Issue'); }
    const materialReturn = e.target.closest('[data-material-return-job]'); if (materialReturn?.dataset.materialReturnJob) { const job = all('serviceJobs').find((r) => r.id === materialReturn.dataset.materialReturnJob); if (job) return openForm('challans', null, { date: today(), jobNo: E.serviceJobs.label(job), customer: job.customer, type: 'Service', materialType: 'Return' }, '', false, null, 'Material Return'); }
    const related = e.target.closest('[data-related]');
    if (related) return openTradingRelated(related.dataset.related, related.dataset.id);
    const trade = e.target.closest('[data-trade-action]');
    if (trade) return tradingAction(trade.dataset.id, trade.dataset.tradeAction);
    const serviceInvoiceCancel = e.target.closest('[data-cancel-service-invoice]');
    if (serviceInvoiceCancel) {
      const invoice = all('invoices').find((record) => String(record.id) === String(serviceInvoiceCancel.dataset.cancelServiceInvoice));
      if (invoice) return openInvoiceCancelDialog(invoice, route);
      return;
    }
    const ra = e.target.closest('[data-rowact]');
    if (ra) {
      const { ent, id } = ra.dataset;
      if (ra.dataset.rowact === 'assign-visit') return assignVisit(id);
      if (ra.dataset.rowact === 'view') return openDetailRecord(ent, id);
      if (ra.dataset.rowact === 'edit') return openForm(ent, id);
      if (ra.dataset.rowact === 'del') { const r = all(ent).find((x) => x.id === id); if (ent === 'counterSales' && r) { const inv = all('invoices').find((invoice) => invoice.source === 'Trading' && invoice.status !== 'Cancelled' && matchesNo(invoice.jobNo, r.no)); if (inv) return toast('Cancel invoice ' + inv.no + ' before deleting this order'); const batches = tradingDispatchEntries(r); if (batches.length) return toast('Delete all dispatches before deleting this order'); } if (ent === 'challans' && r && challanHasInvoicedMaterial(r)) { toast('This material is already invoiced and cannot be deleted.'); return; } if (ent === 'challans' && r?.type === 'Rental' && r.materialType === 'Issue' && rentalIssueHasReturns(r)) { toast('This issue cannot be deleted because material has already been returned.'); return; } if (r && !E[ent].noDelete && confirmDel(E[ent].one)) { remove(ent, id); toast(`${E[ent].one} ${r.no || ''} deleted`); route(); } return; }
    }
    const a = e.target.closest('[data-act]'); if (!a || a.closest('#overlay')) return;
    const act = a.dataset.act;
    if (act === 'new') { const main = $('#main'); const seed = main && main.dataset.filter ? JSON.parse(main.dataset.filter) : {}; openForm(a.dataset.ent, null, seed, '', false, null, a.dataset.title ? 'New ' + a.dataset.title : undefined); }
    if (act === 'logout') { if (window.confirm('Log out of DG Set ERP?')) logout(); return; }
    if (act === 'menu') {
      const side = $('#side');
      if (!side) return;
      if (mobileMenu.matches) {
        const open = side.classList.toggle('open');
        $('#scrim').classList.toggle('open', open);
        (open ? side.querySelector('.sidebar-close') : $('#module-menu-toggle')).focus();
      } else {
        sidebarHidden = !sidebarHidden;
        side.closest('.shell').classList.toggle('sidebar-hidden', sidebarHidden);
        try { localStorage.setItem(sidebarPreferenceKey, sidebarHidden ? '1' : '0'); } catch (e) { /* optional preference */ }
      }
      syncSidebarButton();
    }
    if (act === 'csv') exportCsv(a.dataset.ent, a.dataset.src);
  });

  // one-time renumbering of records saved before the new formats (LD → 26-27/LN…, SJC → 26-27/JN…)
  function migrateNumbers() {
    const plan = [['leads', /(^|\/)LD\//], ['serviceJobs', /(^|\/)SJC\//]];
    const map = {};
    plan.forEach(([ent, re]) => {
      const old = all(ent).filter((r) => re.test(r.no || '')).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      old.forEach((r) => { const was = r.no; r.no = ''; r.no = nextNo(ent, r); map[was] = r.no; });
      if (old.length) persist(ent);
    });
    const olds = Object.keys(map); if (!olds.length) return;
    Object.keys(E).forEach((ent) => {
      let touched = false;
      all(ent).forEach((r) => Object.keys(r).forEach((k) => {
        const v = r[k]; if (typeof v !== 'string' || v.startsWith('data:')) return;
        olds.forEach((o) => { if (v === o || v.startsWith(o + ' ') || v.includes(o)) { r[k] = r[k].split(o).join(map[o]); touched = true; } });
      }));
      if (touched) persist(ent);
    });
    toast(`Updated ${olds.length} old number${olds.length > 1 ? 's' : ''} to the new format`);
  }
  // one-time clean-up requested on 2 Dec 2026: remove all leads, jobs, challans and invoices (masters are kept)
  try {
    if (!localStorage.getItem(KEY + 'reset-2026-12-02')) {
      const had = ['leads', 'serviceJobs', 'challans', 'invoices'].reduce((n, ent) => n + all(ent).length, 0);
      ['leads', 'serviceJobs', 'challans', 'invoices'].forEach((ent) => { localStorage.removeItem(KEY + ent); cache[ent] = []; });
      localStorage.setItem(KEY + 'reset-2026-12-02', '1');
      if (had) setTimeout(() => toast('All leads, jobs, delivery challans and invoices have been cleared'), 300);
    }
  } catch (e) { /* keep app usable */ }
  function runMigrations() {
  try {
    const rentalIssues = all('challans').filter((row) => row.type === 'Rental' && row.materialType !== 'Return')
      .sort((a, b) => String(a.date || a.createdAt || '').localeCompare(String(b.date || b.createdAt || '')) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const sequence = new Map(); let changed = false;
    rentalIssues.forEach((row) => {
      const fiscalYear = fy(row.date || row.createdAt); const next = (sequence.get(fiscalYear) || 0) + 1; sequence.set(fiscalYear, next);
      const number = `M/${fiscalYear}/${String(next).padStart(4, '0')}`;
      if (row.no !== number) { row.no = number; changed = true; }
    });
    if (changed) persist('challans');
  } catch (e) { /* keep app usable */ }
  try { migrateNumbers(); } catch (e) { /* keep app usable */ }
  try {
    const map = { 'Assigned': 'Open', 'In Progress': 'Open', 'FSR Pending': 'Open', 'Closed': 'Complete' }; let ch = false;
    all('serviceJobs').forEach((j) => { if (map[j.status]) { j.status = map[j.status]; ch = true; } }); if (ch) persist('serviceJobs');
  } catch (e) { /* keep app usable */ }

  try {
    let changed = false;
    all('serviceJobs').forEach((job) => { const before = job.subtasks || '[]'; const after = JSON.stringify(parseSubs(before)); if (after !== before) { job.subtasks = after; changed = true; } });
    if (changed) persist('serviceJobs');
  } catch (e) { /* keep app usable */ }

  try {
    const users = all('users'); let add = false;
    all('engineers').forEach((e) => { if (e.name && !users.some((u) => u.name === e.name)) { users.push({ id: uid(), createdAt: new Date().toISOString(), no: '', name: e.name, mobile: e.mobile || '', branch: e.branch || '' }); add = true; } });
    if (add) persist('users');
  } catch (e) { /* keep app usable */ }
  }

  let pending = null;
  function route() {
    const h = location.hash.replace(/^#\/?/, ''); const [path, qs] = h.split('?'); const [mod, view] = path.split('/');
    const q = new URLSearchParams(qs || '');
    if (M[mod]) renderModule(mod, view || (mod === 'leads' ? 'service' : mod === 'jobs' ? 'jobs' : mod === 'amc' ? 'calendar' : 'dashboard'), q);
    else if (mod === 'new-lead') renderNewLeadChooser();
    else renderHome();
    window.scrollTo(0, 0);
    if (pending) { const p = pending; pending = null; setTimeout(p, 30); }
  }
  window.addEventListener('hashchange', () => { if (!ONLINE) return; closeDrawer(); route(); });

  // ---------- sign-in and loading from the database ----------
  function authScreen(setup, msg) {
    ONLINE = false; document.title = (setup ? 'Set up' : 'Sign in') + ' — DG Set ERP';
    const fld = (k, l, type, ac) => `<div class="fld"><label for="a_${k}">${l} <span class="req" aria-hidden="true">*</span></label><input id="a_${k}" name="${k}" type="${type}"${ac ? ` autocomplete="${ac}"` : ''} required></div>`;
    app().innerHTML = `<main class="auth"><form class="authcard" id="authf" novalidate>
      <div class="authbrand"><span class="logo">DG</span><span>DG Set ERP</span></div>
      <h1>${setup ? 'Create the admin login' : 'Sign in'}</h1>
      ${setup ? '<p class="sub">First-time setup. Enter the setup code you were given, then choose the admin username and password.</p>' + fld('code', 'Setup code', 'text', 'off') + fld('name', 'Your name', 'text', 'name') : ''}
      ${fld('username', 'Username', 'text', 'username')}${fld('password', 'Password', 'password', setup ? 'new-password' : 'current-password')}
      <p class="autherr" id="autherr" role="alert">${esc(msg || '')}</p>
      <button class="btn btn-primary" type="submit">${setup ? 'Create admin and sign in' : 'Sign in'}</button></form></main>`;
    $('#a_' + (setup ? 'code' : 'username')).focus();
    $('#authf').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = new FormData(e.target); const body = Object.fromEntries(f.entries());
      const btn = e.target.querySelector('button'); btn.disabled = true; $('#autherr').textContent = '';
      try { const res = await api(setup ? 'setup' : 'login', body); ME = res.user; await loadAll(); }
      catch (err) { $('#autherr').textContent = err.message; btn.disabled = false; }
    });
  }
  function importLocal() {
    if (localStorage.getItem(KEY + 'imported')) return;
    const serverEmpty = !Object.values(cache).some((l) => l.length); let n = 0;
    if (serverEmpty) {
      const keys = []; for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.forEach((k) => {
        if (!k || !k.startsWith(KEY)) return; const ent = k.slice(KEY.length); if (!E[ent] && ent !== 'engineers') return;
        try { const l = JSON.parse(localStorage.getItem(k) || '[]'); if (Array.isArray(l) && l.length) { cache[ent] = l.filter((r) => r && r.id); n += cache[ent].length; persist(ent); } } catch (e) { /* skip */ }
      });
    }
    localStorage.setItem(KEY + 'imported', '1');
    if (n) toast(`Moved ${n} records from this browser into the database`);
  }
  let searchableSelectSequence = 0;
  let openSearchableSelect = null;
  function enhanceSearchableSelect(select) {
    if (!select || select.tagName !== 'SELECT' || select.multiple || select.size > 1 || select.dataset.searchEnhanced === '1' || select.classList.contains('native-select') || select.hidden) return;
    select.dataset.searchEnhanced = '1';
    searchableSelectSequence += 1;
    const wrapper = document.createElement('div');
    wrapper.className = 'searchable-select' + (select.classList.contains('search') ? ' search' : '');
    if (select.style.flex) wrapper.style.flex = select.style.flex;
    if (select.style.width) wrapper.style.width = select.style.width;
    if (select.style.minWidth) wrapper.style.minWidth = select.style.minWidth;
    if (select.style.maxWidth) wrapper.style.maxWidth = select.style.maxWidth;
    if (select.classList.contains('locked')) wrapper.classList.add('locked');
    const input = document.createElement('input');
    input.type = 'text'; input.className = 'searchable-select-input' + (select.classList.contains('locked') ? ' locked' : '');
    input.id = select.id ? select.id + '-search' : 'searchable-select-input-' + searchableSelectSequence;
    input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-haspopup', 'listbox'); input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'searchable-select-list-' + searchableSelectSequence);
    input.placeholder = select.dataset.searchPlaceholder || 'Type to search…';
    if (select.getAttribute('aria-label')) input.setAttribute('aria-label', select.getAttribute('aria-label'));
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'searchable-select-toggle'; toggle.tabIndex = -1; toggle.setAttribute('aria-hidden', 'true'); toggle.textContent = '▾';
    const list = document.createElement('div');
    list.id = 'searchable-select-list-' + searchableSelectSequence; list.className = 'searchable-select-options'; list.setAttribute('role', 'listbox'); list.hidden = true;
    document.body.appendChild(list);
    wrapper.append(input, toggle);
    select.before(wrapper); wrapper.appendChild(select); select.classList.add('searchable-select-source'); select.tabIndex = -1;
    const relatedLabel = select.id ? [...document.querySelectorAll('label[for]')].find((label) => label.htmlFor === select.id) : null;
    if (relatedLabel) relatedLabel.htmlFor = input.id;
    const state = { wrapper, input, toggle, list, select, choices: [], active: 0, close: null, render: null, position: null };
    const selectedText = () => select.selectedIndex >= 0 ? String(select.options[select.selectedIndex].textContent || '').trim() : '';
    const sync = () => {
      if (!state.input.matches(':focus') || !state.list.hidden) input.value = selectedText();
      input.disabled = select.disabled;
      toggle.disabled = select.disabled;
      wrapper.classList.toggle('is-disabled', select.disabled);
      wrapper.classList.toggle('is-error', !!select.closest('.fld.err'));
      wrapper.classList.toggle('is-locked', select.classList.contains('locked'));
      input.classList.toggle('locked', select.classList.contains('locked'));
    };
    const position = () => {
      if (list.hidden) return;
      const rect = input.getBoundingClientRect();
      const height = Math.min(260, Math.max(90, list.scrollHeight || 180));
      const below = window.innerHeight - rect.bottom;
      const top = below >= Math.min(height, 180) || rect.top < height ? rect.bottom + 2 : Math.max(4, rect.top - height - 2);
      list.style.left = Math.max(4, rect.left) + 'px';
      list.style.top = top + 'px';
      list.style.width = Math.max(120, rect.width) + 'px';
      list.style.maxHeight = Math.max(90, Math.min(260, top < rect.top ? rect.top - top - 4 : window.innerHeight - top - 8)) + 'px';
    };
    const render = (query) => {
      const needle = String(query || '').trim().toLocaleLowerCase();
      list.replaceChildren();
      state.choices = [...select.options].filter((option) => !needle || String(option.textContent || '').toLocaleLowerCase().includes(needle));
      state.active = 0;
      if (!state.choices.length) {
        const empty = document.createElement('div'); empty.className = 'searchable-select-empty'; empty.textContent = 'No matching options'; list.appendChild(empty);
      } else {
        state.choices.forEach((option, index) => {
          const item = document.createElement('button');
          item.type = 'button'; item.className = 'searchable-select-option'; item.setAttribute('role', 'option');
          item.setAttribute('aria-selected', String(option.value === select.value)); item.disabled = option.disabled;
          item.textContent = String(option.textContent || '').trim();
          item.addEventListener('mousedown', (event) => event.preventDefault());
          item.addEventListener('click', () => {
            select.value = option.value;
            select.dispatchEvent(new Event('input', { bubbles: true }));
            select.dispatchEvent(new Event('change', { bubbles: true }));
            input.value = item.textContent; close();
            input.dispatchEvent(new Event('searchable-select-change', { bubbles: true }));
          });
          if (index === state.active) item.classList.add('active');
          list.appendChild(item);
        });
      }
      list.hidden = false; input.setAttribute('aria-expanded', 'true'); position();
    };
    const close = (restore = false) => {
      list.hidden = true; input.setAttribute('aria-expanded', 'false');
      if (openSearchableSelect === state) openSearchableSelect = null;
      if (restore) input.value = selectedText();
    };
    state.render = render; state.position = position; state.close = close;
    const open = (query) => {
      if (select.disabled) return;
      if (openSearchableSelect && openSearchableSelect !== state) openSearchableSelect.close(true);
      openSearchableSelect = state;
      render(query == null ? '' : query);
    };
    input.addEventListener('focus', () => { sync(); });
    input.addEventListener('click', () => { if (list.hidden) open(''); });
    input.addEventListener('input', () => { if (list.hidden) open(input.value); else render(input.value); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); if (list.hidden) open(input.value);
        const available = [...list.querySelectorAll('.searchable-select-option:not(:disabled)')];
        if (!available.length) return;
        state.active = (state.active + (event.key === 'ArrowDown' ? 1 : -1) + available.length) % available.length;
        available.forEach((option, index) => option.classList.toggle('active', index === state.active));
        available[state.active].scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'Enter' && !list.hidden) {
        event.preventDefault();
        const available = [...list.querySelectorAll('.searchable-select-option:not(:disabled)')];
        if (available[state.active]) available[state.active].click();
      } else if (event.key === 'Tab') close(true);
    });
    toggle.addEventListener('click', () => { if (list.hidden) { input.focus(); open(''); } else { close(true); input.focus(); } });
    select.addEventListener('change', sync);
    select.addEventListener('input', sync);
    select.focus = () => input.focus();
    select.click = () => { input.focus(); open(''); };
    new MutationObserver(() => { sync(); if (!list.hidden) render(input.value); }).observe(select, { childList: true, subtree: true, characterData: true, attributes: true });
    sync();
  }
  function installSearchableSelects() {
    const scan = (node) => {
      if (!node || node.nodeType !== 1) return;
      if (node.matches('select')) enhanceSearchableSelect(node);
      node.querySelectorAll?.('select').forEach(enhanceSearchableSelect);
    };
    scan(document.body);
    new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('mousedown', (event) => {
      if (openSearchableSelect && !openSearchableSelect.wrapper.contains(event.target) && !openSearchableSelect.list.contains(event.target)) openSearchableSelect.close(true);
    });
    window.addEventListener('resize', () => openSearchableSelect?.position());
    window.addEventListener('scroll', () => openSearchableSelect?.position(), true);
  }
  installSearchableSelects();

    async function loadAll() {
    app().innerHTML = '<main class="auth"><p class="muted">Loading…</p></main>';
    const d = await api('all'); const data = d.data || {};
    staffLogins = d.staffLogins || {};
    Object.keys(cache).forEach((k) => delete cache[k]); Object.keys(synced).forEach((k) => delete synced[k]);
    Object.keys(data).forEach((ent) => {
      cache[ent] = data[ent].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      synced[ent] = {}; cache[ent].forEach((r) => { synced[ent][r.id] = JSON.stringify(r); });
    });
    ONLINE = true; importLocal(); runMigrations(); route();
  }
  async function logout() { try { await api('logout', {}); } catch (e) { /* ignore */ } location.hash = '#/'; location.reload(); }
  async function boot() {
    app().innerHTML = '<main class="auth"><p class="muted">Loading…</p></main>';
    try {
      const st = await api('status');
      if (st.setup) return authScreen(true);
      if (!st.user) return authScreen(false);
      ME = st.user; await loadAll();
    } catch (e) {
      if (e.message === 'login') return;
      app().innerHTML = `<main class="auth"><div class="authcard"><h1>Can't reach the server</h1><p class="sub">${esc(e.message)}</p><button class="btn btn-primary" type="button" onclick="location.reload()">Try again</button></div></main>`;
    }
  }
  boot();
})();
