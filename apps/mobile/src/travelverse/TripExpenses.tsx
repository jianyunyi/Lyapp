import { expenseCategories, maxExpenses, parseExpenseAmount, summarizeExpenses, type Expense, type ExpenseCategory } from "@travelverse/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Text, TextInput, View } from "react-native";
import { api, ApiRequestError } from "../api";
import { Button, color, s } from "./ui";

const categories = Object.entries(expenseCategories) as [ExpenseCategory, string][];
const blank = { title: "", amount: "", category: "transport" as ExpenseCategory, estimate: true };

const hasDraft = (form: typeof blank) => form.title !== "" || form.amount !== "" || form.category !== blank.category || form.estimate !== blank.estimate;

export function TripExpenses({ tripId, onDirty, onPending }: {
  tripId: string;
  onDirty: (dirty: boolean) => void;
  onPending: (pending: boolean) => void;
}) {
  const client = useQueryClient();
  const key = ["trip-budget", tripId];
  const query = useQuery({ queryKey: key, queryFn: () => api.getBudget(tripId) });
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<number>();
  const [baseVersion, setBaseVersion] = useState<number>();
  const [feedback, setFeedback] = useState("");
  const [reloadFailed, setReloadFailed] = useState(false);
  const save = useMutation({
    mutationFn: ({ version, expenses }: { version: number; expenses: Expense[] }) => api.replaceExpenses(tripId, version, expenses),
    onSuccess: async (saved) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData(key, saved);
      clear();
      setFeedback("费用记录已保存");
    },
  });
  const dirty = editing !== undefined || hasDraft(form);
  useEffect(() => {
    onPending(save.isPending);
    return () => onPending(false);
  }, [onPending, save.isPending]);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  function clear() {
    setForm(blank); setEditing(undefined); setBaseVersion(undefined); setFeedback("");
  }
  const budget = query.data;
  const conflict = (save.error instanceof ApiRequestError && save.error.status === 409) ||
    (baseVersion !== undefined && budget !== undefined && baseVersion !== budget.version);
  const blocked = save.isPending || conflict || query.isFetching;
  function change(patch: Partial<typeof blank>) {
    if (!budget) return;
    const next = { ...form, ...patch };
    setBaseVersion(editing !== undefined || hasDraft(next) ? baseVersion ?? budget.version : undefined);
    setForm(next); setFeedback("");
  }
  function refresh() {
    void query.refetch().then((result) => {
      setReloadFailed(result.isError);
      if (result.isError) return;
      setEditing(undefined); setBaseVersion(hasDraft(form) ? result.data?.version : undefined); save.reset();
      setFeedback(hasDraft(form) ? "已载入最新费用。保留的表单可另存为一条费用。" : "已载入最新费用。");
    });
  }

  if (!budget) return <View style={s.card}><Text style={s.strong}>费用记录</Text>
    <Text style={s.muted}>{query.isError ? "无法读取费用记录" : "正在读取费用…"}</Text>
    {query.isError && <Button light label="重试读取费用" onPress={() => void query.refetch()} />}
  </View>;
  const summary = summarizeExpenses(budget.expenses, budget.limit_minor);
  const money = (minor: number) => `${budget.currency} ${(minor / 100).toLocaleString("zh-CN", { maximumFractionDigits: 2 })}`;

  return <View style={s.card}>
    <Text accessibilityRole="header" style={s.heading}>费用记录</Text>
    <Text style={s.body}>预计费用 {money(summary.estimated)} · 实际支出 {money(summary.actual)}</Text>
    <Text style={s.strong}>费用合计 {money(summary.total)}</Text>
    <Text style={s.muted}>{summary.remaining < 0 ? "超出预算" : "剩余预算"} {money(Math.abs(summary.remaining))}</Text>
    <Text style={s.strong}>分类汇总</Text>
    {categories.map(([key, name]) => <Text style={s.muted} key={key}>{name} · {money(summary.byCategory.get(key) ?? 0)}</Text>)}
    {!budget.expenses.length && <Text style={s.muted}>还没有费用记录。</Text>}
    {budget.expenses.map((entry, index) => <View key={index} style={{ gap: 6, paddingVertical: 8 }}>
      <Text style={s.strong}>{entry.title}</Text><Text style={s.muted}>{expenseCategories[entry.category]} · {entry.is_estimate ? "预计" : "实际"} · {money(entry.amount_minor)}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button light disabled={blocked || dirty} label={`编辑${entry.title}`} onPress={() => {
          setEditing(index); setBaseVersion(budget.version); setFeedback("");
          setForm({ title: entry.title, amount: (entry.amount_minor / 100).toFixed(2), category: entry.category, estimate: entry.is_estimate });
        }} />
        <Button light disabled={blocked || dirty} label={`删除${entry.title}`} onPress={() => Alert.alert("删除费用？", entry.title, [
          { text: "取消", style: "cancel" },
          { text: "删除", style: "destructive", onPress: () => save.mutate({ version: budget.version, expenses: budget.expenses.filter((_, n) => n !== index) }) },
        ])} />
      </View>
    </View>)}
    <Text style={s.strong}>{editing === undefined ? "添加费用" : "编辑费用"}</Text>
    <TextInput style={s.input} accessibilityLabel="费用名称" placeholder="费用名称" maxLength={80} value={form.title} editable={!blocked} onChangeText={(title) => change({ title })} />
    <TextInput style={s.input} accessibilityLabel="费用金额" placeholder="费用金额" keyboardType="decimal-pad" maxLength={14} value={form.amount} editable={!blocked} onChangeText={(amount) => change({ amount })} />
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {categories.map(([category, name]) => <Button key={category} light={form.category !== category} disabled={blocked} label={name} onPress={() => change({ category })} />)}
    </View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Button light={!form.estimate} disabled={blocked} label="预计费用" onPress={() => change({ estimate: true })} />
      <Button light={form.estimate} disabled={blocked} label="实际支出" onPress={() => change({ estimate: false })} />
    </View>
    <Button disabled={blocked || editing === undefined && budget.expenses.length >= maxExpenses} label={save.isPending ? "正在保存…" : "保存费用"} onPress={() => {
      const title = form.title.trim();
      const amount = parseExpenseAmount(form.amount.replace(",", "."));
      if (!title || amount === null) { setFeedback("请填写费用名称和大于零的金额，最多两位小数。"); return; }
      const item: Expense = { title, amount_minor: amount, category: form.category, is_estimate: form.estimate };
      save.mutate({ version: baseVersion ?? budget.version, expenses: editing === undefined ? [...budget.expenses, item] :
        budget.expenses.map((expense, index) => editing === index ? item : expense) });
    }} />
    {budget.expenses.length >= maxExpenses && editing === undefined && <Text style={s.muted}>最多可记录 {maxExpenses} 条费用。删除一条后即可继续添加。</Text>}
    {dirty && <Button light disabled={save.isPending} label="取消费用编辑" onPress={clear} />}
    {conflict && <><Text accessibilityRole="alert" style={{ color: color.red }}>费用记录已更新，当前表单仍保留。</Text>
      <Button light disabled={query.isFetching} label="载入最新费用" onPress={refresh} /></>}
    {!conflict && save.isError && <Text accessibilityRole="alert" style={{ color: color.red }}>{save.error.message}</Text>}
    {reloadFailed && <Text accessibilityRole="alert" style={{ color: color.red }}>载入失败，请重试。</Text>}
    {!!feedback && <Text accessibilityLiveRegion="polite" style={s.muted}>{feedback}</Text>}
  </View>;
}
