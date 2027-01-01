import { useEffect, useState, type FormEvent } from "react";
import { expenseCategories, maxExpenses, parseExpenseAmount, summarizeExpenses, type Expense, type ExpenseCategory, type Trip, type TripBudget } from "@travelverse/contracts";
import { getBudget, replaceExpenses, RequestError } from "./api/client";

const categories = Object.entries(expenseCategories) as [ExpenseCategory, string][];
const blank = { title: "", amount: "", category: "transport" as ExpenseCategory, estimate: true };

export function BudgetWorkspace({ trip, local, onSaveLocal, onDirty, onPending }: {
  trip: Trip;
  local: boolean;
  onSaveLocal: (budget: TripBudget) => void;
  onDirty: (value: boolean) => void;
  onPending: (value: boolean) => void;
}) {
  const [budget, setBudget] = useState<TripBudget | undefined>(() => local
    ? trip.localBudget ?? { version: 1, currency: trip.currency, limit_minor: trip.budgetTotalMinor, expenses: [] }
    : undefined);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<number>();
  const [loading, setLoading] = useState(!local);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const dirty = editing !== undefined || form.title !== "" || form.amount !== "" || form.category !== blank.category || form.estimate !== blank.estimate;

  useEffect(() => {
    if (local) return;
    let active = true;
    void getBudget(trip.id).then((data) => {
      if (active) setBudget(data);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "无法读取费用记录");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [local, trip.id]);

  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    onPending(saving);
    return () => onPending(false);
  }, [onPending, saving]);

  async function reload() {
    if (loading || saving) return;
    if (dirty && !window.confirm("载入后会退出当前编辑，已填写的名称和金额会保留。继续吗？")) return;
    setLoading(true); setError(""); setMessage("");
    try {
      setBudget(await getBudget(trip.id));
      setEditing(undefined);
      setConflict(false);
      setMessage("已载入最新费用");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法读取费用记录");
    } finally { setLoading(false); }
  }

  async function save(expenses: Expense[], success: string, resetForm: boolean) {
    if (!budget || saving || loading || conflict) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const updated = local
        ? { ...budget, version: budget.version + 1, expenses }
        : await replaceExpenses(trip.id, budget.version, expenses);
      if (local) onSaveLocal(updated);
      setBudget(updated);
      if (resetForm) { setForm(blank); setEditing(undefined); }
      setMessage(success);
    } catch (cause) {
      setConflict(cause instanceof RequestError && cause.status === 409);
      setError(cause instanceof Error ? cause.message : "无法保存费用，请重试");
    } finally { setSaving(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!budget) return;
    const title = form.title.trim();
    const amount = parseExpenseAmount(form.amount);
    if (!title || amount === null) { setError("请填写费用名称和大于零的金额，最多两位小数。"); return; }
    const expense: Expense = { title, amount_minor: amount, category: form.category, is_estimate: form.estimate };
    if (editing === undefined && budget.expenses.length >= maxExpenses) return;
    void save(editing === undefined ? [...budget.expenses, expense] : budget.expenses.map((entry, index) => index === editing ? expense : entry), "费用已保存", true);
  }

  const summary = budget && summarizeExpenses(budget.expenses, budget.limit_minor);
  const money = (minor: number) => new Intl.NumberFormat("zh-CN", { style: "currency", currency: trip.currency, maximumFractionDigits: 2 }).format(minor / 100);
  const blocked = loading || saving || conflict;
  return <div className="workspace-expenses">
    {loading && <p role="status">正在读取费用…</p>}
    {error && <p role="alert" className="workspace-error">{error}{conflict && dirty ? "，已填写的费用仍保留。" : ""}</p>}
    {(conflict || !budget && !loading) && <button className="quiet-button" disabled={loading} onClick={() => void reload()}>载入最新费用</button>}
    {budget && summary && <>
      <dl className="workspace-expense-totals">
        <div><dt>预计费用</dt><dd>{money(summary.estimated)}</dd></div>
        <div><dt>实际支出</dt><dd>{money(summary.actual)}</dd></div>
        <div><dt>费用合计</dt><dd>{money(summary.total)}</dd></div>
        <div><dt>{summary.remaining < 0 ? "超出预算" : "剩余预算"}</dt><dd>{money(Math.abs(summary.remaining))}</dd></div>
      </dl>
      <h3>分类汇总</h3>
      <ul className="workspace-expense-list">{categories.map(([key, name]) => <li key={key}><span>{name}</span><strong>{money(summary.byCategory.get(key) ?? 0)}</strong></li>)}</ul>
      <h3>费用记录</h3>
      {!budget.expenses.length && <p className="workspace-note">还没有费用记录，可以添加预计费用或实际支出。</p>}
      <ul className="workspace-expense-list">{budget.expenses.map((entry, index) => <li key={index}>
        <div><strong>{entry.title}</strong><small>{expenseCategories[entry.category]} · {entry.is_estimate ? "预计" : "实际"} · {money(entry.amount_minor)}</small></div>
        <div className="workspace-actions">
          <button className="quiet-button" aria-label={`编辑${entry.title}`} disabled={blocked || dirty} onClick={() => {
            setEditing(index); setError(""); setMessage("");
            setForm({ title: entry.title, amount: (entry.amount_minor / 100).toFixed(2), category: entry.category, estimate: entry.is_estimate });
          }}>编辑</button>
          <button className="quiet-button" aria-label={`删除${entry.title}`} disabled={blocked || dirty} onClick={() => {
            if (window.confirm(`删除“${entry.title}”？`)) void save(budget.expenses.filter((_, n) => n !== index), "费用已删除", false);
          }}>删除</button>
        </div>
      </li>)}</ul>
      <form className="workspace-expense-form" onSubmit={submit}>
        <h3>{editing === undefined ? "添加费用" : "编辑费用"}</h3>
        <label className="workspace-control">费用名称<input required maxLength={80} disabled={blocked} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
        <label className="workspace-control">费用金额（{trip.currency}）<input required inputMode="decimal" maxLength={14} disabled={blocked} value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} /></label>
        <label className="workspace-control">费用分类<select disabled={blocked} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value as ExpenseCategory })}>
          {categories.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label className="workspace-control">费用性质<select disabled={blocked} value={form.estimate ? "estimate" : "actual"} onChange={(event) => setForm({ ...form, estimate: event.target.value === "estimate" })}>
          <option value="estimate">预计费用</option><option value="actual">实际支出</option>
        </select></label>
        <div className="workspace-actions"><button className="tv-primary" disabled={blocked || editing === undefined && budget.expenses.length >= maxExpenses}>{saving ? "正在保存…" : "保存费用"}</button>
          {dirty && <button type="button" className="quiet-button" disabled={saving} onClick={() => { setEditing(undefined); setForm(blank); if (!conflict) setError(""); }}>取消编辑</button>}</div>
      </form>
      {budget.expenses.length >= maxExpenses && editing === undefined && <p className="workspace-note">最多可记录 {maxExpenses} 条费用。删除一条后即可继续添加。</p>}
    </>}
    {message && <p role="status" className="workspace-note">{message}</p>}
  </div>;
}
