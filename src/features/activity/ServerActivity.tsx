import { supabase } from "../../shared/lib/supabase";
import { bounds } from "./model";
import Activity, { pageSize, type FetchEvents } from "./Activity";

const load: FetchEvents = async ({ action, day }, offset, signal) => {
  let query = supabase.from("audit_logs").select("id,action,created_at");
  if (action) query = query.eq("action", action);
  if (day) {
    const [start, end] = bounds(day);
    query = query.gte("created_at", start).lt("created_at", end);
  }
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + pageSize)
    .abortSignal(signal);
  if (error) throw error;
  return data;
};
export default function ServerActivity() {
  return <Activity load={load} />;
}
