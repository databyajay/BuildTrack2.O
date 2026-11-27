import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownUp, Edit2, Plus, Search, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  MATERIAL_CATEGORIES,
  MATERIAL_UNITS,
  type MaterialItem,
} from '../types/buildtrack';
import { formatDateIN, formatINR, formatINRCompact, todayISO } from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal } from '../components/ui/Modal';

export function MaterialsPage() {
  const {
    materials,
    inventoryMovements,
    vendors,
    createDocRecord,
    updateDocRecord,
    deleteDocRecord,
  } = useBuildTrack();

  const [tab, setTab] = useState<'inventory' | 'movements' | 'analysis'>('inventory');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [movementModal, setMovementModal] = useState<{
    material: MaterialItem;
    type: 'Purchase' | 'Usage' | 'Adjustment';
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    category: 'Cement',
    unit: 'bags',
    requiredQty: '',
    purchasedQty: '0',
    usedQty: '0',
    currentStock: '0',
    minStockLevel: '50',
    purchaseRate: '',
    supplierId: '',
    supplierName: '',
    notes: '',
  });

  const [mvForm, setMvForm] = useState({
    date: todayISO(),
    quantity: '',
    rate: '',
    supplierName: '',
    notes: '',
  });

  const filtered = useMemo(() => {
    return materials.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          (m.supplierName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [materials, categoryFilter, search]);

  const lowStock = useMemo(
    () => materials.filter((m) => m.currentStock <= m.minStockLevel),
    [materials]
  );

  const totalPurchaseSpend = useMemo(
    () => materials.reduce((s, m) => s + (m.totalPurchaseCost || 0), 0),
    [materials]
  );

  const estimatedRemainingProcurementCost = useMemo(
    () =>
      materials.reduce((s, m) => {
        // Explicit rule from prompt: Remaining to procure = max(0, requiredQty - available usable stock)
        const remainingToProcure = Math.max(0, m.requiredQty - m.currentStock);
        return s + remainingToProcure * (m.purchaseRate || 0);
      }, 0),
    [materials]
  );

  const costAnalysisData = useMemo(() => {
    return materials.map((m) => ({
      name: m.name.replace(' (DEMO)', '').slice(0, 18),
      Spent: m.totalPurchaseCost,
      RemainingEst: Math.max(0, m.requiredQty - m.currentStock) * m.purchaseRate,
    }));
  }, [materials]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      category: 'Cement',
      unit: 'bags',
      requiredQty: '1000',
      purchasedQty: '0',
      usedQty: '0',
      currentStock: '0',
      minStockLevel: '100',
      purchaseRate: '400',
      supplierId: '',
      supplierName: '',
      notes: '',
    });
    setMaterialModalOpen(true);
  };

  const openEdit = (m: MaterialItem) => {
    setEditing(m);
    setForm({
      name: m.name,
      category: m.category,
      unit: m.unit,
      requiredQty: String(m.requiredQty),
      purchasedQty: String(m.purchasedQty),
      usedQty: String(m.usedQty),
      currentStock: String(m.currentStock),
      minStockLevel: String(m.minStockLevel),
      purchaseRate: String(m.purchaseRate),
      supplierId: m.supplierId || '',
      supplierName: m.supplierName || '',
      notes: m.notes || '',
    });
    setMaterialModalOpen(true);
  };

  const openMovement = (material: MaterialItem, type: 'Purchase' | 'Usage' | 'Adjustment') => {
    setMovementModal({ material, type });
    setMvForm({
      date: todayISO(),
      quantity: '',
      rate: String(material.purchaseRate || ''),
      supplierName: material.supplierName || '',
      notes: '',
    });
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const req = Math.max(0, Number(form.requiredQty) || 0);
      const pur = Math.max(0, Number(form.purchasedQty) || 0);
      const used = Math.max(0, Number(form.usedQty) || 0);
      const stock = Math.max(0, Number(form.currentStock) || 0);
      const minLvl = Math.max(0, Number(form.minStockLevel) || 0);
      const rate = Math.max(0, Number(form.purchaseRate) || 0);
      const v = vendors.find((x) => x.id === form.supplierId);

      const payload = {
        name: form.name.trim().slice(0, 160),
        category: form.category,
        unit: form.unit,
        requiredQty: req,
        purchasedQty: pur,
        usedQty: used,
        currentStock: stock,
        minStockLevel: minLvl,
        purchaseRate: rate,
        totalPurchaseCost: editing ? editing.totalPurchaseCost : pur * rate,
        supplierId: form.supplierId,
        supplierName: (v?.name || form.supplierName).trim().slice(0, 160),
        lastPurchaseDate: editing?.lastPurchaseDate || (pur > 0 ? todayISO() : ''),
        notes: form.notes.trim().slice(0, 1000),
      };

      if (editing) {
        await updateDocRecord('materials', editing.id, payload);
      } else {
        await createDocRecord('materials', 'mat', payload);
      }
      setMaterialModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementModal) return;
    const qty = Number(mvForm.quantity);
    if (!Number.isFinite(qty) || qty === 0) return;

    const { material, type } = movementModal;
    const rate = Math.max(0, Number(mvForm.rate) || material.purchaseRate || 0);
    setSaving(true);
    try {
      let nextPurchased = material.purchasedQty;
      let nextUsed = material.usedQty;
      let nextStock = material.currentStock;
      let nextTotalCost = material.totalPurchaseCost;
      let nextLastPurchaseDate = material.lastPurchaseDate || '';

      if (type === 'Purchase') {
        const absQty = Math.abs(qty);
        nextPurchased += absQty;
        nextStock += absQty;
        nextTotalCost += absQty * rate;
        nextLastPurchaseDate = mvForm.date;
      } else if (type === 'Usage') {
        const absQty = Math.abs(qty);
        nextUsed += absQty;
        nextStock = Math.max(0, nextStock - absQty);
      } else {
        // Stock Adjustment sets physical delta (+ or -)
        nextStock = Math.max(0, nextStock + qty);
      }

      await createDocRecord(
        'inventoryMovements',
        'mov',
        {
          materialId: material.id,
          materialName: material.name,
          date: mvForm.date,
          type,
          quantity: qty,
          unit: material.unit,
          rate,
          totalCost: Math.abs(qty) * rate,
          supplierName: mvForm.supplierName.trim().slice(0, 160),
          notes: mvForm.notes.trim().slice(0, 1000),
        },
        { appendOnly: true }
      );

      await updateDocRecord('materials', material.id, {
        purchasedQty: nextPurchased,
        usedQty: nextUsed,
        currentStock: nextStock,
        purchaseRate: type === 'Purchase' && rate > 0 ? rate : material.purchaseRate,
        totalPurchaseCost: nextTotalCost,
        lastPurchaseDate: nextLastPurchaseDate,
        supplierName:
          type === 'Purchase' && mvForm.supplierName.trim()
            ? mvForm.supplierName.trim().slice(0, 160)
            : material.supplierName || '',
      });

      setMovementModal(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Materials & Inventory</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track physical stock, consumption, low-stock alerts, and remaining procurement quantities
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Material
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Tracked Materials</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{materials.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active inventory lines</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Material Purchases</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(totalPurchaseSpend)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Cumulative procurement cost</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Est. Remaining Procurement</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {formatINR(estimatedRemainingProcurementCost)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Based on (Required − Current Stock)</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Low Stock Alerts</div>
          <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${lowStock.length > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
            {lowStock.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Items at or below minimum threshold</div>
        </div>
      </div>

      {lowStock.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Low Stock Alert:</strong>{' '}
            {lowStock.map((m) => `${m.name} (${m.currentStock} ${m.unit} left, min ${m.minStockLevel})`).join(' · ')}
          </div>
        </div>
      )}

      {/* Tabs & Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['inventory', 'movements', 'analysis'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'inventory'
                ? 'Inventory Register'
                : t === 'movements'
                  ? `Stock Movements (${inventoryMovements.length})`
                  : 'Cost Analysis'}
            </button>
          ))}
        </div>
        {tab === 'inventory' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search material or supplier…"
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="All">All Categories</option>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Inventory Table */}
      {tab === 'inventory' && (
        filtered.length === 0 ? (
          <EmptyState
            title="No materials in inventory"
            description="Add cement, steel, bricks, sand, aggregate, pipes, electricals, and paint to track site stock and procurement."
            actionLabel="Add Material"
            onAction={openCreate}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Material & Supplier</th>
                    <th className="py-3 px-4 text-right">Required</th>
                    <th className="py-3 px-4 text-right">Purchased</th>
                    <th className="py-3 px-4 text-right">Used</th>
                    <th className="py-3 px-4 text-right">Current Stock</th>
                    <th className="py-3 px-4 text-right">Remaining to Procure</th>
                    <th className="py-3 px-4 text-right">Rate / Total Cost</th>
                    <th className="py-3 px-4 text-right">Stock Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((m) => {
                    const remainingToProcure = Math.max(0, m.requiredQty - m.currentStock);
                    const isLow = m.currentStock <= m.minStockLevel;
                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{m.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {m.category} · {m.supplierName || 'No supplier linked'}
                            {m.lastPurchaseDate ? ` · Last bought ${formatDateIN(m.lastPurchaseDate)}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {m.requiredQty.toLocaleString('en-IN')} {m.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {m.purchasedQty.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {m.usedQty.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className={`font-semibold ${isLow ? 'text-red-700' : 'text-emerald-700'}`}>
                            {m.currentStock.toLocaleString('en-IN')} {m.unit}
                          </div>
                          {isLow && <div className="text-[10px] text-red-600 font-sans font-semibold">Low Stock (Min {m.minStockLevel})</div>}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-800 whitespace-nowrap">
                          {remainingToProcure.toLocaleString('en-IN')} {m.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-slate-900">{formatINR(m.totalPurchaseCost)}</div>
                          <div className="text-[11px] text-slate-500">{formatINR(m.purchaseRate)}/{m.unit}</div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openMovement(m, 'Purchase')}
                              className="px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded"
                            >
                              + Buy
                            </button>
                            <button
                              type="button"
                              onClick={() => openMovement(m, 'Usage')}
                              className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded"
                            >
                              − Use
                            </button>
                            <button
                              type="button"
                              onClick={() => openMovement(m, 'Adjustment')}
                              title="Stock Adjustment"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                            >
                              <ArrowDownUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(m)}
                              title="Edit Material"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteDocRecord('materials', m.id)}
                              title="Delete"
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Stock Movement History */}
      {tab === 'movements' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Material</th>
                  <th className="py-3 px-4">Movement Type</th>
                  <th className="py-3 px-4 text-right">Quantity</th>
                  <th className="py-3 px-4 text-right">Cost Value</th>
                  <th className="py-3 px-4">Supplier / Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {inventoryMovements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{formatDateIN(mv.date)}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{mv.materialName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          mv.type === 'Purchase'
                            ? 'text-emerald-700'
                            : mv.type === 'Usage'
                              ? 'text-amber-700'
                              : 'text-sky-700'
                        }`}
                      >
                        {mv.type}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                      {mv.type === 'Purchase' ? '+' : mv.type === 'Usage' ? '−' : ''}
                      {mv.quantity.toLocaleString('en-IN')} {mv.unit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {mv.totalCost ? formatINR(mv.totalCost) : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {mv.supplierName ? `${mv.supplierName} · ` : ''}
                      {mv.notes || '—'}
                    </td>
                  </tr>
                ))}
                {inventoryMovements.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No stock movements recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Material Cost Analysis Chart */}
      {tab === 'analysis' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Material Cost Analysis</h2>
          <p className="text-xs text-slate-500 mb-4">
            Total purchase cost spent vs estimated cost to procure remaining required quantities
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={costAnalysisData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={74} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                <Bar dataKey="Spent" name="Spent So Far" fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="RemainingEst" name="Est. Remaining to Procure" fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Add/Edit Material Modal */}
      <Modal
        open={materialModalOpen}
        onClose={() => setMaterialModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Material to Inventory'}
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Material Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. UltraTech OPC 53 Grade Cement"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              >
                {MATERIAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Unit *</label>
              <select
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                className={inputClass}
              >
                {MATERIAL_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Total Required Qty *</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.requiredQty}
                onChange={(e) => setForm({ ...form, requiredQty: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Current Physical Stock *</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.currentStock}
                onChange={(e) => setForm({ ...form, currentStock: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Min Stock Alert Level *</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Purchase Rate (₹ per unit) *</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.purchaseRate}
                onChange={(e) => setForm({ ...form, purchaseRate: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Supplier</label>
              <select
                value={form.supplierId}
                onChange={(e) => {
                  const v = vendors.find((x) => x.id === e.target.value);
                  setForm({ ...form, supplierId: e.target.value, supplierName: v?.name || '' });
                }}
                className={inputClass}
              >
                <option value="">— Select Vendor —</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Or Supplier Name</label>
              <input
                type="text"
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setMaterialModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : editing ? 'Update Material' : 'Add Material'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement Modal */}
      <Modal
        open={Boolean(movementModal)}
        onClose={() => setMovementModal(null)}
        title={
          movementModal
            ? `${movementModal.type} — ${movementModal.material.name}`
            : 'Stock Movement'
        }
        subtitle={
          movementModal
            ? `Current physical stock: ${movementModal.material.currentStock} ${movementModal.material.unit}`
            : undefined
        }
        size="md"
      >
        {movementModal && (
          <form onSubmit={handleSaveMovement} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Date *</label>
                <input
                  type="date"
                  required
                  value={mvForm.date}
                  onChange={(e) => setMvForm({ ...mvForm, date: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>
                  {movementModal.type === 'Adjustment'
                    ? `Adjustment Delta (+ / − ${movementModal.material.unit}) *`
                    : `Quantity (${movementModal.material.unit}) *`}
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={mvForm.quantity}
                  onChange={(e) => setMvForm({ ...mvForm, quantity: e.target.value })}
                  placeholder={movementModal.type === 'Adjustment' ? 'e.g. -10 or +25' : 'e.g. 100'}
                  className={inputClass}
                />
              </div>
            </div>
            {movementModal.type === 'Purchase' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Unit Purchase Rate (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={mvForm.rate}
                    onChange={(e) => setMvForm({ ...mvForm, rate: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Supplier</label>
                  <input
                    type="text"
                    value={mvForm.supplierName}
                    onChange={(e) => setMvForm({ ...mvForm, supplierName: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>
            )}
            <div>
              <label className={labelClass}>Notes</label>
              <textarea
                rows={2}
                value={mvForm.notes}
                onChange={(e) => setMvForm({ ...mvForm, notes: e.target.value })}
                placeholder="Challan number, floor used on, or physical count verification notes…"
                className={inputClass}
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" onClick={() => setMovementModal(null)} className={btnSecondary}>Cancel</button>
              <button type="submit" disabled={saving} className={btnPrimary}>
                {saving ? 'Recording…' : `Record ${movementModal.type}`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
