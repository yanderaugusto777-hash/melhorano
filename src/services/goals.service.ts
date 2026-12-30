import { supabase } from "@/lib/supabase/client";

export type GoalStatus = "active" | "paused" | "completed" | "canceled";

export interface GoalRecord {
  id: string;
  workspace_id: string;
  name: string;
  category: string | null;
  goal_type: string;
  status: GoalStatus;
  target_cents: number;
  current_cents: number;
  deadline: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoalContributionRecord {
  id: string;
  workspace_id: string;
  goal_id: string;
  created_by: string | null;
  kind: "deposit" | "withdraw";
  amount_cents: number;
  contribution_date: string;
  notes: string | null;
  created_at: string;
}

export interface GoalWithContributions extends GoalRecord {
  contributions: GoalContributionRecord[];
}

export async function fetchGoalsWithContributions(workspaceId: string): Promise<GoalWithContributions[]> {
  const [goalsRes, contribRes] = await Promise.all([
    supabase
      .from("goals")
      .select("id, workspace_id, name, category, goal_type, status, target_cents, current_cents, deadline, created_at, updated_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false }),
    supabase
      .from("goal_contributions")
      .select("id, workspace_id, goal_id, created_by, kind, amount_cents, contribution_date, notes, created_at")
      .eq("workspace_id", workspaceId)
      .order("contribution_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  if (goalsRes.error) throw goalsRes.error;
  if (contribRes.error) throw contribRes.error;

  const goals = (goalsRes.data ?? []) as GoalRecord[];
  const contributions = (contribRes.data ?? []) as GoalContributionRecord[];

  const byGoal = new Map<string, GoalContributionRecord[]>();
  for (const c of contributions) {
    const list = byGoal.get(c.goal_id) ?? [];
    list.push(c);
    byGoal.set(c.goal_id, list);
  }

  return goals.map((g) => ({
    ...g,
    contributions: byGoal.get(g.id) ?? [],
  }));
}

export async function createGoal(input: {
  workspace_id: string;
  name: string;
  goal_type: string;
  target_cents: number;
  current_cents: number;
  deadline?: string | null;
}): Promise<GoalRecord> {
  const { data, error } = await supabase
    .from("goals")
    .insert({
      workspace_id: input.workspace_id,
      name: input.name.trim(),
      goal_type: input.goal_type.trim() || "custom",
      status: "active",
      target_cents: input.target_cents,
      current_cents: input.current_cents,
      deadline: input.deadline || null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as GoalRecord;
}

export async function updateGoal(
  id: string,
  input: {
    name?: string;
    goal_type?: string;
    target_cents?: number;
    deadline?: string | null;
    status?: GoalStatus;
  }
): Promise<GoalRecord> {
  const { data, error } = await supabase
    .from("goals")
    .update(input)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return data as GoalRecord;
}

export async function recordGoalMovement(input: {
  goal_id: string;
  kind: "deposit" | "withdraw";
  amount_cents: number;
  movement_date: string;
  notes?: string | null;
}): Promise<GoalRecord> {
  const { data, error } = await supabase.rpc("record_goal_movement", {
    p_goal_id: input.goal_id,
    p_kind: input.kind,
    p_amount_cents: input.amount_cents,
    p_movement_date: input.movement_date,
    p_notes: input.notes?.trim() || null,
  });

  if (error) throw error;
  return data as GoalRecord;
}
