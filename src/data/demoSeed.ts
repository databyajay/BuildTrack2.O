import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { MAIN_PROJECT_ID } from '../types/buildtrack';
import { generateId, numberToIndianWords, todayISO } from '../utils/format';

const SITE_PHOTO_RCC = '/src/assets/images/site_rcc_structure_1795710026411.jpg';
const SITE_PHOTO_BRICK = '/src/assets/images/site_brickwork_phase_1795710058022.jpg';
const SITE_PHOTO_REBAR = '/src/assets/images/site_slab_rebar_1795710084808.jpg';

function relativeISO(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function initializeEmptyProject(uid: string, actorEmail: string): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'projects', MAIN_PROJECT_ID), {
    projectId: MAIN_PROJECT_ID,
    name: 'My Construction Project',
    address: '',
    details: '',
    startDate: todayISO(),
    targetCompletionDate: '',
    totalBudget: 0,
    currency: 'INR',
    partner1Name: 'Partner 1',
    partner1Email: 'ajay.data.acc@gmail.com',
    partner1Phone: '',
    partner2Name: 'Partner 2',
    partner2Email: 'varun.pandey4369@gmail.com',
    partner2Phone: '',
    nextReceiptNumber: 1,
    nextTransactionNumber: 1,
    demoDataSeeded: false,
    createdBy: uid,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'auditLogs', generateId('aud_init')), {
    projectId: MAIN_PROJECT_ID,
    entityType: 'Project',
    entityId: MAIN_PROJECT_ID,
    action: 'Create',
    summary: 'Initialized empty BuildTrack real project workspace (automatic demo seeding disabled)',
    beforeSummary: '',
    afterSummary: 'My Construction Project initialized with zero demo records',
    actorEmail,
    actorName: actorEmail.split('@')[0],
    createdBy: uid,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'projects/main-project (empty init)');
  }
}

export async function seedDemoProjectData(
  uid: string,
  actorEmail: string,
  projectExists = false
): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const meta = {
    projectId: MAIN_PROJECT_ID,
    isDemo: true,
    createdBy: uid,
    createdAt: now,
    updatedAt: now,
  };

  const appendOnlyMeta = {
    projectId: MAIN_PROJECT_ID,
    isDemo: true,
    createdBy: uid,
    createdAt: now,
  };

  // 1. Project master document
  if (projectExists) {
    batch.update(doc(db, 'projects', MAIN_PROJECT_ID), {
      demoDataSeeded: true,
      updatedAt: now,
    });
  } else {
    batch.set(doc(db, 'projects', MAIN_PROJECT_ID), {
      projectId: MAIN_PROJECT_ID,
      name: 'Shreeji Heights — G+4 Residential (DEMO)',
      address: 'Plot 42, Sector 9, Baner Annex, Pune, Maharashtra 411045',
      details:
        'Sample fictional G+4 residential apartment project (12 units, 2BHK & 3BHK) jointly managed by both partners. Remove or replace demo data anytime from Settings.',
      startDate: relativeISO(-150),
      targetCompletionDate: relativeISO(210),
      totalBudget: 24000000,
      currency: 'INR',
      partner1Name: 'Ajay (Partner 1)',
      partner1Email: 'ajay.data.acc@gmail.com',
      partner1Phone: '+91 98200 11223',
      partner2Name: 'Varun (Partner 2)',
      partner2Email: 'varun.pandey4369@gmail.com',
      partner2Phone: '+91 98200 44556',
      nextReceiptNumber: 5,
      nextTransactionNumber: 9,
      demoDataSeeded: true,
      createdBy: uid,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 2. Accounts
  const accounts = [
    {
      id: 'demo_acc_hdfc',
      name: 'Joint Project Current A/C (DEMO)',
      accountType: 'Bank Account',
      accountNumber: 'XXXX-4821',
      bankName: 'HDFC Bank',
      openingBalance: 150000,
      notes: 'Primary joint partnership operating account (Sample)',
    },
    {
      id: 'demo_acc_cash',
      name: 'Site Petty Cash Box (DEMO)',
      accountType: 'Project Cash',
      accountNumber: 'SITE-CASH-01',
      bankName: 'On-Site Cash',
      openingBalance: 75000,
      notes: 'Daily labour wages and urgent site cash purchases (Sample)',
    },
    {
      id: 'demo_acc_upi',
      name: 'Project UPI Merchant (DEMO)',
      accountType: 'UPI Account',
      accountNumber: 'shreejiheights@okhdfcbank',
      bankName: 'HDFC UPI',
      openingBalance: 25000,
      notes: 'Quick vendor & transport UPI payouts (Sample)',
    },
    {
      id: 'demo_acc_p1',
      name: 'Partner 1 Personal Imprest (DEMO)',
      accountType: 'Partner Account',
      accountNumber: 'P1-IMPREST',
      bankName: 'Partner Direct',
      openingBalance: 0,
      notes: 'Tracks direct expenses paid personally by Partner 1 (Sample)',
    },
  ];
  accounts.forEach(({ id, ...rest }) => batch.set(doc(db, 'accounts', id), { ...meta, ...rest }));

  // 3. Vendors
  const vendors = [
    {
      id: 'demo_ven_cement',
      name: 'Mahalaxmi Building Suppliers (DEMO)',
      vendorType: 'Material Supplier',
      contactPerson: 'Ramesh Kulkarni',
      phone: '+91 98111 22334',
      address: 'MIDC Yard 14, Bhosari, Pune',
      servicesProvided: 'OPC 53 Cement, River Sand, 20mm Aggregate',
      openingBalance: 0,
      notes: '15-day credit cycle on bulk cement loads (Sample)',
    },
    {
      id: 'demo_ven_steel',
      name: 'Deccan TMT Steel Distributors (DEMO)',
      vendorType: 'Material Supplier',
      contactPerson: 'Suresh Deshmukh',
      phone: '+91 98222 33445',
      address: 'Steel Market, Kalamboli Road',
      servicesProvided: 'Fe-550D TMT Bars (8mm, 12mm, 16mm), Binding Wire',
      openingBalance: 0,
      notes: 'Direct mill dispatch with weighbridge slip (Sample)',
    },
    {
      id: 'demo_ven_rcc',
      name: 'Vishwakarma Civil Contractors (DEMO)',
      vendorType: 'Civil Contractor',
      contactPerson: 'Prakash Jadhav',
      phone: '+91 98333 44556',
      address: 'Wakad Link Road, Pune',
      servicesProvided: 'RCC Shuttering, Slab Casting, Brickwork Labour',
      openingBalance: 0,
      notes: 'Rate contract per sq ft of slab area (Sample)',
    },
    {
      id: 'demo_ven_mep',
      name: 'Apex Electrical & Plumbing Works (DEMO)',
      vendorType: 'MEP Contractor',
      contactPerson: 'Nitin Patil',
      phone: '+91 98444 55667',
      address: 'Pimpri Industrial Area',
      servicesProvided: 'Concealed PVC Conduits, CPVC Piping, Drainage',
      openingBalance: 0,
      notes: 'Stage-wise billing for slab conduits & wall chasing (Sample)',
    },
  ];
  vendors.forEach(({ id, ...rest }) => batch.set(doc(db, 'vendors', id), { ...meta, ...rest }));

  // 4. Owners Investment
  const investments = [
    {
      id: 'demo_inv_1',
      date: relativeISO(-140),
      partner: 'Partner 1',
      entryKind: 'Capital Contribution',
      investmentType: 'Initial Investment',
      amount: 3500000,
      paymentMethod: 'Bank Transfer',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Initial land development & sanction capital (Sample)',
      status: 'Confirmed',
    },
    {
      id: 'demo_inv_2',
      date: relativeISO(-138),
      partner: 'Partner 2',
      entryKind: 'Capital Contribution',
      investmentType: 'Initial Investment',
      amount: 3200000,
      paymentMethod: 'Bank Transfer',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Initial foundation & excavation capital (Sample)',
      status: 'Confirmed',
    },
    {
      id: 'demo_inv_3',
      date: relativeISO(-65),
      partner: 'Partner 2',
      entryKind: 'Capital Contribution',
      investmentType: 'Additional Investment',
      amount: 1200000,
      paymentMethod: 'Bank Transfer',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Second tranche for RCC steel procurement (Sample)',
      status: 'Confirmed',
    },
    {
      id: 'demo_inv_4',
      date: relativeISO(-30),
      partner: 'Partner 1',
      entryKind: 'Capital Contribution',
      investmentType: 'Additional Investment',
      amount: 900000,
      paymentMethod: 'Bank Transfer',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Third floor slab & brickwork tranche (Sample)',
      status: 'Confirmed',
    },
    {
      id: 'demo_inv_5',
      date: relativeISO(-18),
      partner: 'Partner 1',
      entryKind: 'Personal Payment',
      investmentType: 'Emergency Funding',
      amount: 145000,
      paymentMethod: 'UPI',
      accountId: 'demo_acc_p1',
      accountName: 'Partner 1 Personal Imprest (DEMO)',
      notes: 'Paid urgent municipal water connection & pump repair personally (Sample)',
      status: 'Confirmed',
    },
    {
      id: 'demo_inv_6',
      date: relativeISO(-8),
      partner: 'Partner 1',
      entryKind: 'Reimbursement',
      investmentType: 'Other',
      amount: 60000,
      paymentMethod: 'Bank Transfer',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Partial reimbursement of personal site payment (Not new capital) (Sample)',
      status: 'Confirmed',
    },
  ];
  investments.forEach(({ id, ...rest }) => batch.set(doc(db, 'investments', id), { ...meta, ...rest }));

  // 5. Expenses
  const expenses = [
    {
      id: 'demo_exp_1',
      txCode: 'EXP-0001',
      date: relativeISO(-120),
      category: 'Permissions',
      description: 'Municipal Building Plan Approval & Commencement Fees (DEMO)',
      amount: 680000,
      vendorName: 'Municipal Corporation Treasury',
      paymentMethod: 'Bank Transfer',
      paidBy: 'Partner 1',
      paidPersonally: false,
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Sanction challan #MC-2026-441 (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_2',
      txCode: 'EXP-0002',
      date: relativeISO(-95),
      category: 'Architect',
      description: 'Architectural Working Drawings & Structural RCC Design (DEMO)',
      amount: 420000,
      vendorName: 'Kadam & Associates Architects',
      paymentMethod: 'Bank Transfer',
      paidBy: 'Partner 2',
      paidPersonally: false,
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Stage 1 & 2 structural drawings delivered (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_3',
      txCode: 'EXP-0003',
      date: relativeISO(-72),
      category: 'Steel',
      description: '18 Tonnes Fe-550D TMT Reinforcement Steel Bars (DEMO)',
      amount: 1188000,
      vendorId: 'demo_ven_steel',
      vendorName: 'Deccan TMT Steel Distributors (DEMO)',
      paymentMethod: 'Bank Transfer',
      paidBy: 'Partner 2',
      paidPersonally: false,
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Weighbridge verified 18.02 MT for plinth & 1st/2nd slab (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_4',
      txCode: 'EXP-0004',
      date: relativeISO(-50),
      category: 'Cement',
      description: '850 Bags UltraTech OPC 53 Grade Cement (DEMO)',
      amount: 348500,
      vendorId: 'demo_ven_cement',
      vendorName: 'Mahalaxmi Building Suppliers (DEMO)',
      paymentMethod: 'Bank Transfer',
      paidBy: 'Partner 1',
      paidPersonally: false,
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Batch delivery 1 & 2 stored in dry godown (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_5',
      txCode: 'EXP-0005',
      date: relativeISO(-34),
      category: 'Contractor',
      description: 'RCC Slab 1 & Slab 2 Casting & Shuttering Running Bill #2 (DEMO)',
      amount: 920000,
      vendorId: 'demo_ven_rcc',
      vendorName: 'Vishwakarma Civil Contractors (DEMO)',
      paymentMethod: 'Cheque',
      paidBy: 'Partner 1',
      paidPersonally: false,
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      notes: 'Measured 4,600 sq ft @ ₹200/sq ft (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_6',
      txCode: 'EXP-0006',
      date: relativeISO(-20),
      category: 'Bricks',
      description: '24,000 First-Class Red Clay Bricks & AAC Blocks (DEMO)',
      amount: 264000,
      vendorId: 'demo_ven_cement',
      vendorName: 'Mahalaxmi Building Suppliers (DEMO)',
      paymentMethod: 'UPI',
      paidBy: 'Partner 2',
      paidPersonally: false,
      accountId: 'demo_acc_upi',
      accountName: 'Project UPI Merchant (DEMO)',
      notes: '1st and 2nd floor partition brickwork (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_7',
      txCode: 'EXP-0007',
      date: relativeISO(-10),
      category: 'Labour',
      description: 'Fortnightly Site Labour Muster Roll & Mason Wages (DEMO)',
      amount: 168000,
      vendorId: 'demo_ven_rcc',
      vendorName: 'Vishwakarma Civil Contractors (DEMO)',
      paymentMethod: 'Cash',
      paidBy: 'Partner 1',
      paidPersonally: false,
      accountId: 'demo_acc_cash',
      accountName: 'Site Petty Cash Box (DEMO)',
      notes: 'Disbursed to 18 workers per attendance muster (Sample)',
      status: 'Paid',
    },
    {
      id: 'demo_exp_8',
      txCode: 'EXP-0008',
      date: relativeISO(-3),
      category: 'Electrical',
      description: '3rd Floor Slab Concealed PVC Conduits & Fan Boxes (DEMO)',
      amount: 112500,
      vendorId: 'demo_ven_mep',
      vendorName: 'Apex Electrical & Plumbing Works (DEMO)',
      paymentMethod: 'UPI',
      paidBy: 'Partner 2',
      paidPersonally: false,
      accountId: 'demo_acc_upi',
      accountName: 'Project UPI Merchant (DEMO)',
      notes: 'Supreme FRLS 25mm conduits laid before concrete pour (Sample)',
      status: 'Paid',
    },
  ];
  expenses.forEach(({ id, ...rest }) => batch.set(doc(db, 'expenses', id), { ...meta, ...rest }));

  // 6. Budgets
  const budgets = [
    { id: 'demo_bdg_1', name: 'Excavation & Site Prep', scope: 'Phase', category: 'Excavation', estimatedAmount: 850000, notes: 'Earthwork, dewatering, PCC bed (Sample)' },
    { id: 'demo_bdg_2', name: 'Foundation & Plinth', scope: 'Phase', category: 'Foundation', estimatedAmount: 2400000, notes: 'Footings, plinth beams, anti-termite (Sample)' },
    { id: 'demo_bdg_3', name: 'RCC Structure & Concrete', scope: 'Phase', category: 'RCC', estimatedAmount: 5800000, notes: 'Columns, beams, G+4 slabs, cement & aggregate (Sample)' },
    { id: 'demo_bdg_4', name: 'Structural TMT Steel', scope: 'Category', category: 'Steel', estimatedAmount: 3600000, notes: 'Fe-550D reinforcement steel across all floors (Sample)' },
    { id: 'demo_bdg_5', name: 'Brickwork & Masonry', scope: 'Category', category: 'Brickwork', estimatedAmount: 1950000, notes: 'External & internal masonry walls (Sample)' },
    { id: 'demo_bdg_6', name: 'Plumbing & Sanitary', scope: 'Category', category: 'Plumbing', estimatedAmount: 1650000, notes: 'CPVC, UPVC, overhead tanks, fittings (Sample)' },
    { id: 'demo_bdg_7', name: 'Electrical & Elevators', scope: 'Category', category: 'Electrical', estimatedAmount: 2100000, notes: 'Conduits, wiring, panels, 6-passenger lift (Sample)' },
    { id: 'demo_bdg_8', name: 'Flooring & Finishing', scope: 'Category', category: 'Finishing', estimatedAmount: 3250000, notes: 'Vitrified tiles, granite, painting, doors (Sample)' },
    { id: 'demo_bdg_9', name: 'Labour & Permissions', scope: 'Category', category: 'Labour', estimatedAmount: 2400000, notes: 'Site labour, approvals, architecture & safety (Sample)' },
  ];
  budgets.forEach(({ id, ...rest }) => batch.set(doc(db, 'budgets', id), { ...meta, ...rest }));

  // 7. Materials & Inventory
  const materials = [
    {
      id: 'demo_mat_cement',
      name: 'OPC 53 Grade Cement (DEMO)',
      category: 'Cement',
      unit: 'bags',
      requiredQty: 2400,
      purchasedQty: 850,
      usedQty: 710,
      currentStock: 140,
      minStockLevel: 200,
      purchaseRate: 410,
      totalPurchaseCost: 348500,
      supplierId: 'demo_ven_cement',
      supplierName: 'Mahalaxmi Building Suppliers (DEMO)',
      lastPurchaseDate: relativeISO(-12),
      notes: 'Low stock before 3rd floor slab casting — reorder 400 bags (Sample)',
    },
    {
      id: 'demo_mat_steel',
      name: 'Fe-550D TMT Steel Bars (DEMO)',
      category: 'Steel',
      unit: 'tonnes',
      requiredQty: 42,
      purchasedQty: 18,
      usedQty: 14.5,
      currentStock: 3.5,
      minStockLevel: 4,
      purchaseRate: 66000,
      totalPurchaseCost: 1188000,
      supplierId: 'demo_ven_steel',
      supplierName: 'Deccan TMT Steel Distributors (DEMO)',
      lastPurchaseDate: relativeISO(-28),
      notes: '12mm & 16mm bundles stocked in north yard (Sample)',
    },
    {
      id: 'demo_mat_bricks',
      name: 'Red Clay Masonry Bricks (DEMO)',
      category: 'Bricks',
      unit: 'pieces',
      requiredQty: 65000,
      purchasedQty: 24000,
      usedQty: 16500,
      currentStock: 7500,
      minStockLevel: 5000,
      purchaseRate: 11,
      totalPurchaseCost: 264000,
      supplierId: 'demo_ven_cement',
      supplierName: 'Mahalaxmi Building Suppliers (DEMO)',
      lastPurchaseDate: relativeISO(-20),
      notes: 'Kiln-fired Grade-A bricks for 2nd floor masonry (Sample)',
    },
    {
      id: 'demo_mat_sand',
      name: 'Washed Crushed River Sand (DEMO)',
      category: 'Sand',
      unit: 'cubic feet',
      requiredQty: 9500,
      purchasedQty: 4200,
      usedQty: 3650,
      currentStock: 550,
      minStockLevel: 800,
      purchaseRate: 78,
      totalPurchaseCost: 327600,
      supplierId: 'demo_ven_cement',
      supplierName: 'Mahalaxmi Building Suppliers (DEMO)',
      lastPurchaseDate: relativeISO(-14),
      notes: 'Below minimum stock threshold — schedule 2 tipper loads (Sample)',
    },
    {
      id: 'demo_mat_conduit',
      name: '25mm FRLS Electrical PVC Pipes (DEMO)',
      category: 'Electrical',
      unit: 'pieces',
      requiredQty: 900,
      purchasedQty: 450,
      usedQty: 320,
      currentStock: 130,
      minStockLevel: 100,
      purchaseRate: 145,
      totalPurchaseCost: 65250,
      supplierId: 'demo_ven_mep',
      supplierName: 'Apex Electrical & Plumbing Works (DEMO)',
      lastPurchaseDate: relativeISO(-5),
      notes: 'Supreme FRLS heavy-gauge conduits (Sample)',
    },
  ];
  materials.forEach(({ id, ...rest }) => batch.set(doc(db, 'materials', id), { ...meta, ...rest }));

  const movements = [
    { id: 'demo_mov_1', materialId: 'demo_mat_cement', materialName: 'OPC 53 Grade Cement (DEMO)', date: relativeISO(-50), type: 'Purchase', quantity: 850, unit: 'bags', rate: 410, totalCost: 348500, supplierName: 'Mahalaxmi Building Suppliers (DEMO)', notes: 'Bulk delivery lot 1 & 2' },
    { id: 'demo_mov_2', materialId: 'demo_mat_cement', materialName: 'OPC 53 Grade Cement (DEMO)', date: relativeISO(-10), type: 'Usage', quantity: 140, unit: 'bags', rate: 410, totalCost: 57400, notes: '2nd floor column & lintel casting' },
    { id: 'demo_mov_3', materialId: 'demo_mat_steel', materialName: 'Fe-550D TMT Steel Bars (DEMO)', date: relativeISO(-72), type: 'Purchase', quantity: 18, unit: 'tonnes', rate: 66000, totalCost: 1188000, supplierName: 'Deccan TMT Steel Distributors (DEMO)', notes: 'Mill lot #DE-991' },
    { id: 'demo_mov_4', materialId: 'demo_mat_bricks', materialName: 'Red Clay Masonry Bricks (DEMO)', date: relativeISO(-20), type: 'Purchase', quantity: 24000, unit: 'pieces', rate: 11, totalCost: 264000, supplierName: 'Mahalaxmi Building Suppliers (DEMO)', notes: '3 truckloads delivered' },
  ];
  movements.forEach(({ id, ...rest }) => batch.set(doc(db, 'inventoryMovements', id), { ...appendOnlyMeta, ...rest }));

  // 8. Workers, Attendance, Labour Payments
  const workers = [
    { id: 'demo_wrk_1', name: 'Rajesh Mistri (DEMO)', workerType: 'Skilled Mason', contractorName: 'Vishwakarma Civil Contractors (DEMO)', phone: '+91 97650 10001', dailyWage: 950, workCategory: 'Brickwork & Plaster', advancesPaid: 2000, totalPaid: 14250, active: true, notes: 'Lead head mason (Sample)' },
    { id: 'demo_wrk_2', name: 'Santosh Yadav (DEMO)', workerType: 'Bar Bender', contractorName: 'Vishwakarma Civil Contractors (DEMO)', phone: '+91 97650 10002', dailyWage: 900, workCategory: 'Steel Reinforcement', advancesPaid: 1500, totalPaid: 13500, active: true, notes: 'Slab rebar tying specialist (Sample)' },
    { id: 'demo_wrk_3', name: 'Mahesh Shinde (DEMO)', workerType: 'Carpenter', contractorName: 'Vishwakarma Civil Contractors (DEMO)', phone: '+91 97650 10003', dailyWage: 950, workCategory: 'Shuttering & Formwork', advancesPaid: 1000, totalPaid: 11400, active: true, notes: 'Beam and column centering (Sample)' },
    { id: 'demo_wrk_4', name: 'Kiran Pawar (DEMO)', workerType: 'Helper', contractorName: 'Vishwakarma Civil Contractors (DEMO)', phone: '+91 97650 10004', dailyWage: 600, workCategory: 'General Site Support', advancesPaid: 500, totalPaid: 9000, active: true, notes: 'Curing and material handling (Sample)' },
    { id: 'demo_wrk_5', name: 'Deepak Sharma (DEMO)', workerType: 'Electrician', contractorName: 'Apex Electrical & Plumbing Works (DEMO)', phone: '+91 97650 10005', dailyWage: 1050, workCategory: 'Electrical Conduits', advancesPaid: 0, totalPaid: 8400, active: true, notes: 'Slab conduit routing (Sample)' },
  ];
  workers.forEach(({ id, ...rest }) => batch.set(doc(db, 'workers', id), { ...meta, ...rest }));

  const attendanceDates = [relativeISO(-2), relativeISO(-1), relativeISO(0)];
  let attIdx = 1;
  attendanceDates.forEach((dt) => {
    workers.forEach((w, idx) => {
      const status = idx === 3 && dt === relativeISO(-1) ? 'Half Day' : 'Present';
      const ot = idx === 1 && dt === relativeISO(0) ? 2 : 0;
      const base = status === 'Present' ? w.dailyWage : status === 'Half Day' ? w.dailyWage / 2 : 0;
      const earnedAmount = Math.round(base + (ot * w.dailyWage) / 8);
      batch.set(doc(db, 'attendance', `demo_att_${attIdx++}`), {
        ...meta,
        workerId: w.id,
        workerName: w.name,
        date: dt,
        status,
        overtimeHours: ot,
        dailyWageSnapshot: w.dailyWage,
        earnedAmount,
        notes: ot > 0 ? 'Overtime for slab rebar check' : '',
      });
    });
  });

  batch.set(doc(db, 'labourPayments', 'demo_lpay_1'), {
    ...appendOnlyMeta,
    workerId: 'demo_wrk_1',
    workerName: 'Rajesh Mistri (DEMO)',
    date: relativeISO(-7),
    amount: 6650,
    paymentType: 'Wage',
    paymentMethod: 'Cash',
    accountId: 'demo_acc_cash',
    notes: 'Weekly wage payout (Sample)',
  });
  batch.set(doc(db, 'labourPayments', 'demo_lpay_2'), {
    ...appendOnlyMeta,
    workerId: 'demo_wrk_2',
    workerName: 'Santosh Yadav (DEMO)',
    date: relativeISO(-5),
    amount: 1500,
    paymentType: 'Advance',
    paymentMethod: 'UPI',
    accountId: 'demo_acc_upi',
    notes: 'Festival advance (Sample)',
  });

  // 9. Customers & Units
  const customers = [
    {
      id: 'demo_cust_1',
      fullName: 'Vikram & Sneha Joshi (DEMO)',
      phone: '+91 98901 11122',
      email: 'vikram.joshi.demo@example.com',
      address: 'Aundh, Pune 411007',
      unitNumber: 'Flat 101',
      floor: '1st Floor',
      propertyType: '2 BHK — 1,080 sq ft',
      bookingDate: relativeISO(-110),
      agreementDate: relativeISO(-90),
      agreementValue: 6400000,
      status: 'Active',
      notes: 'SBI Home Loan sanctioned — disbursement linked to slab milestones (Sample)',
    },
    {
      id: 'demo_cust_2',
      fullName: 'Ananya Deshpande (DEMO)',
      phone: '+91 98902 33344',
      email: 'ananya.d.demo@example.com',
      address: 'Kothrud, Pune 411038',
      unitNumber: 'Flat 202',
      floor: '2nd Floor',
      propertyType: '3 BHK — 1,420 sq ft',
      bookingDate: relativeISO(-82),
      agreementDate: relativeISO(-60),
      agreementValue: 8200000,
      status: 'Active',
      notes: 'Self-funded buyer — milestone schedule 20/20/20/20/20 (Sample)',
    },
    {
      id: 'demo_cust_3',
      fullName: 'Rohan & Meera Mehta (DEMO)',
      phone: '+91 98903 55566',
      email: 'rohan.mehta.demo@example.com',
      address: 'Viman Nagar, Pune 411014',
      unitNumber: 'Flat 301',
      floor: '3rd Floor',
      propertyType: '2 BHK — 1,080 sq ft',
      bookingDate: relativeISO(-40),
      agreementDate: relativeISO(-22),
      agreementValue: 6600000,
      status: 'Booked',
      notes: 'Booking token & plinth installment received (Sample)',
    },
  ];
  customers.forEach(({ id, ...rest }) => batch.set(doc(db, 'customers', id), { ...meta, ...rest }));

  // 10. Customer Receipts (Project Inflows)
  const receipts = [
    {
      id: 'demo_rcp_1',
      receiptNumber: 'BT-RCP-0001',
      receiptDate: relativeISO(-105),
      customerId: 'demo_cust_1',
      customerName: 'Vikram & Sneha Joshi (DEMO)',
      unitNumber: 'Flat 101',
      amountReceived: 1200000,
      amountInWords: numberToIndianWords(1200000),
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'UTR-HDFC202600112',
      receivedBy: 'Partner 1',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      paymentPurpose: 'Booking & Agreement Milestone (20%)',
      agreementValueSnapshot: 6400000,
      previousOutstanding: 6400000,
      remainingOutstanding: 5200000,
      notes: 'RTGS cleared in joint project account (Sample)',
      status: 'Issued',
    },
    {
      id: 'demo_rcp_2',
      receiptNumber: 'BT-RCP-0002',
      receiptDate: relativeISO(-75),
      customerId: 'demo_cust_2',
      customerName: 'Ananya Deshpande (DEMO)',
      unitNumber: 'Flat 202',
      amountReceived: 1640000,
      amountInWords: numberToIndianWords(1640000),
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'UTR-ICIC202600884',
      receivedBy: 'Partner 2',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      paymentPurpose: 'Booking & Plinth Completion Milestone',
      agreementValueSnapshot: 8200000,
      previousOutstanding: 8200000,
      remainingOutstanding: 6560000,
      notes: 'Cleared via NEFT (Sample)',
      status: 'Issued',
    },
    {
      id: 'demo_rcp_3',
      receiptNumber: 'BT-RCP-0003',
      receiptDate: relativeISO(-38),
      customerId: 'demo_cust_1',
      customerName: 'Vikram & Sneha Joshi (DEMO)',
      unitNumber: 'Flat 101',
      amountReceived: 1280000,
      amountInWords: numberToIndianWords(1280000),
      paymentMethod: 'Cheque',
      referenceNumber: 'CHQ-409128-SBI',
      receivedBy: 'Partner 1',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      paymentPurpose: '2nd Floor Slab Milestone Disbursement',
      agreementValueSnapshot: 6400000,
      previousOutstanding: 5200000,
      remainingOutstanding: 3920000,
      notes: 'SBI Home Loan tranche #1 (Sample)',
      status: 'Issued',
    },
    {
      id: 'demo_rcp_4',
      receiptNumber: 'BT-RCP-0004',
      receiptDate: relativeISO(-16),
      customerId: 'demo_cust_3',
      customerName: 'Rohan & Meera Mehta (DEMO)',
      unitNumber: 'Flat 301',
      amountReceived: 950000,
      amountInWords: numberToIndianWords(950000),
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'UTR-AXIS202601944',
      receivedBy: 'Partner 2',
      accountId: 'demo_acc_hdfc',
      accountName: 'Joint Project Current A/C (DEMO)',
      paymentPurpose: 'Unit Booking & Allotment Confirmation',
      agreementValueSnapshot: 6600000,
      previousOutstanding: 6600000,
      remainingOutstanding: 5650000,
      notes: 'Allotment letter issued (Sample)',
      status: 'Issued',
    },
  ];
  receipts.forEach(({ id, ...rest }) => batch.set(doc(db, 'receipts', id), { ...meta, ...rest }));

  // 11. Account Transactions (Mirrors inflows, outflows, and an inter-account transfer)
  const accountTxs = [
    { id: 'demo_atx_1', date: relativeISO(-140), txType: 'Owner Contribution', direction: 'Inflow', amount: 3500000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Partner 1 Initial Capital Contribution (DEMO)', reconciled: true, notes: 'Matched bank statement' },
    { id: 'demo_atx_2', date: relativeISO(-138), txType: 'Owner Contribution', direction: 'Inflow', amount: 3200000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Partner 2 Initial Capital Contribution (DEMO)', reconciled: true, notes: 'Matched bank statement' },
    { id: 'demo_atx_3', date: relativeISO(-105), txType: 'Customer Payment', direction: 'Inflow', amount: 1200000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Receipt BT-RCP-0001 — Flat 101 Vikram Joshi (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_4', date: relativeISO(-75), txType: 'Customer Payment', direction: 'Inflow', amount: 1640000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Receipt BT-RCP-0002 — Flat 202 Ananya Deshpande (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_5', date: relativeISO(-72), txType: 'Project Expense', direction: 'Outflow', amount: 2636500, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Sanction, Architect, Steel & Cement Batch Payouts (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_6', date: relativeISO(-65), txType: 'Owner Contribution', direction: 'Inflow', amount: 2100000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Additional Partner Capital Tranches (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_7', date: relativeISO(-38), txType: 'Customer Payment', direction: 'Inflow', amount: 2230000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'Receipts BT-RCP-0003 & BT-RCP-0004 (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_8', date: relativeISO(-34), txType: 'Vendor Payment', direction: 'Outflow', amount: 980000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', description: 'RCC Contractor Bill #2 & Partner Reimbursement (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_9', date: relativeISO(-25), txType: 'Account Transfer', direction: 'Transfer', amount: 300000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', toAccountId: 'demo_acc_cash', toAccountName: 'Site Petty Cash Box (DEMO)', description: 'Cash withdrawal to Site Petty Cash Box (DEMO)', reconciled: true, notes: 'Internal transfer — not counted as expense or income' },
    { id: 'demo_atx_10', date: relativeISO(-22), txType: 'Account Transfer', direction: 'Transfer', amount: 450000, accountId: 'demo_acc_hdfc', accountName: 'Joint Project Current A/C (DEMO)', toAccountId: 'demo_acc_upi', toAccountName: 'Project UPI Merchant (DEMO)', description: 'Top-up Project UPI Account (DEMO)', reconciled: true, notes: 'Internal transfer' },
    { id: 'demo_atx_11', date: relativeISO(-10), txType: 'Project Expense', direction: 'Outflow', amount: 168000, accountId: 'demo_acc_cash', accountName: 'Site Petty Cash Box (DEMO)', description: 'Site Labour Muster Roll Cash Payout (DEMO)', reconciled: true, notes: '' },
    { id: 'demo_atx_12', date: relativeISO(-3), txType: 'Project Expense', direction: 'Outflow', amount: 376500, accountId: 'demo_acc_upi', accountName: 'Project UPI Merchant (DEMO)', description: 'Bricks & Electrical Conduits UPI Payments (DEMO)', reconciled: false, notes: 'Pending monthly UPI statement match' },
  ];
  accountTxs.forEach(({ id, ...rest }) => batch.set(doc(db, 'accountTransactions', id), { ...meta, ...rest }));

  // 12. Construction Tasks
  const tasks = [
    { id: 'demo_tsk_1', name: 'Site Survey, Soil Testing & Municipal Sanction (DEMO)', phase: 'Planning', startDate: relativeISO(-145), dueDate: relativeISO(-115), assignedTo: 'Ajay (Partner 1)', contractorName: 'Kadam & Associates', status: 'Completed', priority: 'High', estimatedCost: 1100000, actualCost: 1100000, progressPercent: 100, notes: 'Commencement certificate obtained' },
    { id: 'demo_tsk_2', name: 'Excavation, PCC & RCC Footing Foundation (DEMO)', phase: 'Foundation', startDate: relativeISO(-112), dueDate: relativeISO(-78), assignedTo: 'Varun (Partner 2)', contractorName: 'Vishwakarma Civil Contractors (DEMO)', status: 'Completed', priority: 'Critical', estimatedCost: 2400000, actualCost: 2320000, progressPercent: 100, notes: 'Plinth check cleared by structural engineer' },
    { id: 'demo_tsk_3', name: '1st & 2nd Floor RCC Columns & Slab Casting (DEMO)', phase: 'RCC Structure', startDate: relativeISO(-75), dueDate: relativeISO(-25), assignedTo: 'Ajay (Partner 1)', contractorName: 'Vishwakarma Civil Contractors (DEMO)', status: 'Completed', priority: 'Critical', estimatedCost: 2900000, actualCost: 2850000, progressPercent: 100, notes: 'Cube test strength 31 MPa passed' },
    { id: 'demo_tsk_4', name: '3rd Floor Roof Slab Rebar & Conduits Casting (DEMO)', phase: 'RCC Structure', startDate: relativeISO(-20), dueDate: relativeISO(5), assignedTo: 'Varun (Partner 2)', contractorName: 'Vishwakarma Civil Contractors (DEMO)', status: 'In Progress', priority: 'Critical', estimatedCost: 1450000, actualCost: 940000, progressPercent: 78, notes: 'Electrical conduits done; concrete pour scheduled in 3 days' },
    { id: 'demo_tsk_5', name: '1st & 2nd Floor External & Partition Brickwork (DEMO)', phase: 'Brickwork', startDate: relativeISO(-18), dueDate: relativeISO(14), assignedTo: 'Ajay (Partner 1)', contractorName: 'Vishwakarma Civil Contractors (DEMO)', status: 'In Progress', priority: 'High', estimatedCost: 1150000, actualCost: 620000, progressPercent: 55, notes: 'Lintel beams poured on 2nd floor east wing' },
    { id: 'demo_tsk_6', name: 'Concealed Plumbing & Drainage Shaft Risers (DEMO)', phase: 'Plumbing', startDate: relativeISO(-8), dueDate: relativeISO(-2), assignedTo: 'Varun (Partner 2)', contractorName: 'Apex Electrical & Plumbing Works (DEMO)', status: 'Delayed', priority: 'High', estimatedCost: 680000, actualCost: 185000, progressPercent: 30, notes: 'Delayed 4 days awaiting CPVC manifold fittings delivery' },
    { id: 'demo_tsk_7', name: 'Internal Gypsum & Sand-Faced External Plastering (DEMO)', phase: 'Plastering', startDate: relativeISO(18), dueDate: relativeISO(55), assignedTo: 'Ajay (Partner 1)', contractorName: 'Vishwakarma Civil Contractors (DEMO)', status: 'Not Started', priority: 'Medium', estimatedCost: 1350000, actualCost: 0, progressPercent: 0, notes: 'Starts after 2nd floor electrical wall chasing' },
    { id: 'demo_tsk_8', name: 'Vitrified Flooring & Granite Staircase Finishing (DEMO)', phase: 'Flooring', startDate: relativeISO(60), dueDate: relativeISO(110), assignedTo: 'Varun (Partner 2)', contractorName: 'Pending Final Quote', status: 'Not Started', priority: 'Medium', estimatedCost: 1850000, actualCost: 0, progressPercent: 0, notes: 'Shortlisting Kajaria & Somany lots' },
  ];
  tasks.forEach(({ id, ...rest }) => batch.set(doc(db, 'tasks', id), { ...meta, ...rest }));

  // 13. Daily Site Progress Logs (with generated architectural photos)
  const dailyLogs = [
    {
      id: 'demo_log_1',
      date: relativeISO(0),
      phase: 'RCC Structure',
      workCompleted:
        'Completed 3rd floor slab TMT reinforcement tying across Grid A–F and finished concealed 25mm FRLS electrical conduit routing with fan drop boxes. Structural consultant inspected cover blocks and lap lengths.',
      workPlanned:
        'Final beam-side shuttering tightening, plumb check, and RMC M25 concrete pour (42 cubic metres) scheduled for tomorrow morning at 8:00 AM.',
      supervisor: 'Mahesh K. (Site Engineer)',
      workersPresent: 22,
      materialsUsed: '1.8 tonnes TMT rebar, 95 PVC conduit pipes, 32 kg binding wire',
      progressPercent: 58,
      issues: 'Cement stock down to 140 bags — need 400-bag replenishment before plastering starts.',
      weather: 'Clear / 29°C',
      notes: 'Structural engineer signed off slab checklist (Sample)',
      photos: [
        { url: SITE_PHOTO_REBAR, caption: '3rd floor slab TMT rebar grid & FRLS electrical conduits' },
      ],
    },
    {
      id: 'demo_log_2',
      date: relativeISO(-2),
      phase: 'Brickwork',
      workCompleted:
        'Completed 2nd floor east-side external 9-inch red clay brickwork up to lintel level and cast RCC lintel beams above Flats 201 & 202 window openings.',
      workPlanned:
        'Begin curing of freshly cast lintels and start internal 4.5-inch partition walls in Flat 202.',
      supervisor: 'Mahesh K. (Site Engineer)',
      workersPresent: 19,
      materialsUsed: '3,200 red clay bricks, 28 bags OPC 53 cement, 160 cft river sand',
      progressPercent: 55,
      issues: 'None — masonry line & plumb verified within 2mm tolerance.',
      weather: 'Sunny / 31°C',
      notes: 'Continuous water curing scheduled 3x daily (Sample)',
      photos: [
        { url: SITE_PHOTO_BRICK, caption: '2nd floor brickwork walls and cast concrete window lintels' },
      ],
    },
    {
      id: 'demo_log_3',
      date: relativeISO(-5),
      phase: 'RCC Structure',
      workCompleted:
        'Deshuttered 2nd floor columns and completed 3rd floor beam bottom staging & vertical props erection across entire floor plate.',
      workPlanned:
        'Lay waterproof shuttering plywood deck sheets and hoist cut-and-bent rebar bundles.',
      supervisor: 'Mahesh K. (Site Engineer)',
      workersPresent: 21,
      materialsUsed: '120 shuttering ply sheets, 450 telescopic props, shuttering oil',
      progressPercent: 52,
      issues: 'Minor 3-hour delay due to crane hydraulic hose replacement.',
      weather: 'Partly Cloudy / 28°C',
      notes: 'Overall structural elevation inspected by both partners (Sample)',
      photos: [
        { url: SITE_PHOTO_RCC, caption: 'Full G+3 structural elevation with formwork staging' },
      ],
    },
  ];
  dailyLogs.forEach(({ id, ...rest }) => batch.set(doc(db, 'dailyLogs', id), { ...meta, ...rest }));

  // 14. Pending Payments
  const pendingPayments = [
    { id: 'demo_pp_1', partyType: 'Vendor', partyName: 'Deccan TMT Steel Distributors (DEMO)', totalDue: 420000, amountPaid: 120000, dueDate: relativeISO(-2), priority: 'Urgent', status: 'Overdue', notes: 'Balance for 3rd floor rebar batch invoice #DT-884 (Sample)' },
    { id: 'demo_pp_2', partyType: 'Contractor', partyName: 'Vishwakarma Civil Contractors (DEMO)', totalDue: 360000, amountPaid: 0, dueDate: relativeISO(4), priority: 'High', status: 'Pending', notes: 'Due upon completion of 3rd floor slab casting (Sample)' },
    { id: 'demo_pp_3', partyType: 'Supplier', partyName: 'Mahalaxmi Building Suppliers (DEMO)', totalDue: 185000, amountPaid: 85000, dueDate: relativeISO(6), priority: 'Medium', status: 'Partial', notes: 'Sand and aggregate running account (Sample)' },
    { id: 'demo_pp_4', partyType: 'Customer Due', partyName: 'Ananya Deshpande — Flat 202 (DEMO)', totalDue: 1640000, amountPaid: 0, dueDate: relativeISO(10), priority: 'High', status: 'Pending', notes: '3rd Floor Slab demand letter scheduled (Sample)' },
  ];
  pendingPayments.forEach(({ id, ...rest }) => batch.set(doc(db, 'pendingPayments', id), { ...meta, ...rest }));

  // 15. Documents Vault
  const documents = [
    { id: 'demo_doc_1', title: 'G+4 Structural RCC Blueprint Rev-3 (DEMO)', category: 'Structural Drawings', fileName: 'Shreeji_Heights_RCC_Rev3.jpg', fileType: 'image/jpeg', fileSize: 428000, fileUrl: SITE_PHOTO_RCC, documentDate: relativeISO(-90), relatedType: 'Task', relatedName: '3rd Floor Roof Slab Rebar & Conduits Casting', notes: 'Stamped by licensed structural engineer (Sample)' },
    { id: 'demo_doc_2', title: 'Municipal Commencement Certificate (DEMO)', category: 'Permission Documents', fileName: 'Municipal_CC_2026_441.pdf', fileType: 'application/pdf', fileSize: 812000, fileUrl: '', documentDate: relativeISO(-120), relatedType: 'Expense', relatedName: 'EXP-0001', notes: 'Approved FSI & setback clearance (Sample)' },
    { id: 'demo_doc_3', title: 'Flat 101 Registered Sale Agreement (DEMO)', category: 'Customer Agreements', fileName: 'Flat_101_Vikram_Joshi_Agreement.pdf', fileType: 'application/pdf', fileSize: 1540000, fileUrl: '', documentDate: relativeISO(-90), relatedType: 'Customer', relatedName: 'Vikram & Sneha Joshi (DEMO)', notes: 'Sub-registrar index-II attached (Sample)' },
    { id: 'demo_doc_4', title: 'Slab Rebar Pre-Pour Inspection Photo (DEMO)', category: 'Site Photographs', fileName: 'Slab_3_Rebar_Inspection.jpg', fileType: 'image/jpeg', fileSize: 392000, fileUrl: SITE_PHOTO_REBAR, documentDate: relativeISO(0), relatedType: 'Task', relatedName: '3rd Floor Roof Slab Rebar & Conduits Casting', notes: 'Verified cover blocks and conduit spacing (Sample)' },
  ];
  documents.forEach(({ id, ...rest }) => batch.set(doc(db, 'documents', id), { ...meta, ...rest }));

  // 16. Issues & Safety
  const issues = [
    {
      id: 'demo_iss_1',
      title: 'Missing Guardrail on 2nd Floor North Scaffolding Bay (DEMO)',
      description: 'Site inspection noted a 4-metre opening without top safety handrail on the north external brickwork scaffold.',
      dateReported: relativeISO(-1),
      priority: 'Critical',
      category: 'Safety Incident',
      assignedTo: 'Prakash Jadhav (Contractor)',
      status: 'In Progress',
      resolution: 'Additional MS safety pipes and toe-boards ordered for immediate installation before morning shift.',
      resolutionDate: '',
      relatedTaskName: '1st & 2nd Floor External & Partition Brickwork (DEMO)',
      photos: [{ url: SITE_PHOTO_BRICK, caption: 'North scaffolding safety review area' }],
    },
    {
      id: 'demo_iss_2',
      title: 'CPVC Plumbing Manifold Delivery Delayed 4 Days (DEMO)',
      description: 'Supplier delayed high-pressure CPVC shaft riser valves, pushing 1st floor shaft plumbing schedule back.',
      dateReported: relativeISO(-4),
      priority: 'High',
      category: 'Construction Delay',
      assignedTo: 'Nitin Patil (MEP)',
      status: 'Open',
      resolution: '',
      resolutionDate: '',
      relatedTaskName: 'Concealed Plumbing & Drainage Shaft Risers (DEMO)',
      photos: [],
    },
    {
      id: 'demo_iss_3',
      title: 'Honeycombing Spotted on Basement Column C-7 (DEMO)',
      description: 'Minor surface honeycombing observed after deshuttering column C-7.',
      dateReported: relativeISO(-28),
      priority: 'Medium',
      category: 'Quality Issue',
      assignedTo: 'Mahesh K. (Site Engineer)',
      status: 'Resolved',
      resolution: 'Chipped loose mortar, applied Fosroc bonding agent and non-shrink polymer grout; structural engineer approved.',
      resolutionDate: relativeISO(-25),
      relatedTaskName: '1st & 2nd Floor RCC Columns & Slab Casting (DEMO)',
      photos: [],
    },
  ];
  issues.forEach(({ id, ...rest }) => batch.set(doc(db, 'issues', id), { ...meta, ...rest }));

  // 17. Initial Audit Log Entry (unique ID so re-seeding never collides with append-only auditLogs)
  batch.set(doc(db, 'auditLogs', generateId('aud_seed')), {
    projectId: MAIN_PROJECT_ID,
    entityType: 'Project',
    entityId: MAIN_PROJECT_ID,
    action: 'Create',
    summary: 'Initialized BuildTrack workspace with clearly labeled fictional DEMO project data',
    beforeSummary: '',
    afterSummary: 'Shreeji Heights — G+4 Residential (DEMO) initialized',
    actorEmail,
    actorName: actorEmail.split('@')[0],
    createdBy: uid,
    createdAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'projects/main-project (demo seed)');
  }
}
