import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  jobDetailSchema,
  pageSchema,
  workerSchema,
  type Job,
  type JobDetail,
  type JobStatus,
  type Worker,
} from "@field-ops/contracts";

const API = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
const WORKERS = [
  { id: "11111111-1111-4111-8111-111111111111", name: "Alex Rivera" },
  { id: "22222222-2222-4222-8222-222222222222", name: "Sam Chen" },
];
type Pending = {
  jobId: string;
  toStatus: JobStatus;
  actor: string;
  note?: string;
  idempotencyKey: string;
};
const QUEUE = "field-ops-pending-v1";
const nextStatus = (status: JobStatus): JobStatus | undefined =>
  (
    ({
      ASSIGNED: "EN_ROUTE",
      EN_ROUTE: "ON_SITE",
      ON_SITE: "COMPLETED",
    }) as Partial<Record<JobStatus, JobStatus>>
  )[status];

export default function App() {
  const [worker, setWorker] = useState(WORKERS[0]),
    [workers, setWorkers] = useState<Worker[]>(WORKERS.map((w) => ({ ...w, email: "" }))),
    [jobs, setJobs] = useState<Job[]>([]),
    [detail, setDetail] = useState<JobDetail | null>(null),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [offline, setOffline] = useState(false),
    [loadError, setLoadError] = useState("");
  const sync = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(QUEUE),
        pending: Pending[] = raw ? JSON.parse(raw) : [],
        remaining: Pending[] = [];
      for (const p of pending) {
        try {
          const r = await fetch(`${API}/jobs/${p.jobId}/advance`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(p),
          });
          if (!r.ok && r.status !== 409) remaining.push(p);
        } catch {
          remaining.push(p);
        }
      }
      await AsyncStorage.setItem(QUEUE, JSON.stringify(remaining));
      setOffline(remaining.length > 0);
      return remaining.length === 0;
    } catch {
      return false;
    }
  }, []);
  const load = useCallback(async () => {
    setBusy(true);
    try {
      await sync();
      const workersResponse = await fetch(`${API}/workers`);
      if (!workersResponse.ok) throw new Error(`Workers request failed (${workersResponse.status})`);
      setWorkers(workerSchema.array().parse(await workersResponse.json()));
      const all: Job[] = [];
      let cursor: string | null = null;
      do {
        const r: Response = await fetch(`${API}/jobs?workerId=${worker.id}&limit=100${cursor ? `&cursor=${cursor}` : ""}`);
        if (!r.ok) throw new Error(`Jobs request failed (${r.status})`);
        const page = pageSchema.parse(await r.json());
        all.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
      setJobs(all);
      setOffline(false);
      setLoadError("");
    } catch (cause) {
      setOffline(true);
      setLoadError(cause instanceof Error ? cause.message : "Could not load jobs");
    } finally {
      setBusy(false);
    }
  }, [worker, sync]);
  useEffect(() => {
    load();
  }, [load]);
  async function advance(toStatus: JobStatus) {
    if (!detail) return;
    const request: Pending = {
      jobId: detail.id,
      toStatus,
      actor: worker.name,
      note: note.trim() || undefined,
      idempotencyKey: `mobile-${detail.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
    setBusy(true);
    try {
      const r = await fetch(`${API}/jobs/${detail.id}/advance`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      setDetail(jobDetailSchema.parse(await r.json()));
      setNote("");
      await load();
    } catch (e) {
      const raw = await AsyncStorage.getItem(QUEUE),
        queue: Pending[] = raw ? JSON.parse(raw) : [];
      queue.push(request);
      await AsyncStorage.setItem(QUEUE, JSON.stringify(queue));
      setOffline(true);
      setNote("");
      Alert.alert(
        "Saved offline",
        "The update will retry when the app reconnects.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (detail) {
    const next = nextStatus(detail.status),
      terminal =
        !next &&
        detail.status !== "ASSIGNED" &&
        detail.status !== "EN_ROUTE" &&
        detail.status !== "ON_SITE";
    return (
      <SafeAreaView style={s.safe}>
        <StatusBar style="dark" />
        <View style={s.header}>
          <Pressable onPress={() => setDetail(null)}>
            <Text style={s.link}>‹ Jobs</Text>
          </Pressable>
          <Text style={s.status}>
            {offline ? "Offline · queued" : "Online"}
          </Text>
        </View>
        <View style={s.body}>
          <Text style={s.title}>{detail.title}</Text>
          <Text style={s.muted}>{detail.address}</Text>
          <Text>{detail.description}</Text>
          <Text style={s.heading}>Timeline</Text>
          {detail.events.map((e) => (
            <View key={e.id} style={s.event}>
              <Text style={s.bold}>{e.toStatus.replace("_", " ")}</Text>
              <Text style={s.muted}>
                {e.actor} · {new Date(e.createdAt).toLocaleString()}
              </Text>
              {e.note && <Text>{e.note}</Text>}
            </View>
          ))}
          {!terminal && (
            <>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Optional note"
                style={s.input}
              />
              <View style={s.actions}>
                {next && (
                  <Pressable
                    disabled={busy}
                    style={s.primary}
                    onPress={() => advance(next)}
                  >
                    <Text style={s.buttonText}>
                      Move to {next.replace("_", " ")}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  disabled={busy}
                  style={s.cancel}
                  onPress={() => advance("CANCELED")}
                >
                  <Text style={s.cancelText}>Cancel job</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar style="light" />
      <View style={s.top}>
        <Text style={s.topTitle}>My jobs</Text>
        <Text style={s.topSub}>
          {offline ? "Offline — updates will sync" : "Worker companion"}
        </Text>
      </View>
      <View style={s.workerRow}>
        {workers.map((w) => (
          <Pressable
            key={w.id}
            style={[s.chip, w.id === worker.id && s.chipActive]}
            onPress={() => setWorker(w)}
          >
            <Text style={w.id === worker.id ? s.buttonText : s.bold}>
              {w.name}
            </Text>
          </Pressable>
        ))}
      </View>
      {loadError && (
        <View style={s.errorBox}>
          <Text style={s.errorTitle}>Could not load assigned jobs</Text>
          <Text style={s.errorText}>{loadError}</Text>
          <Text style={s.errorText}>API: {API}</Text>
          <Pressable style={s.retry} onPress={load}><Text style={s.buttonText}>Retry</Text></Pressable>
        </View>
      )}
      {busy && <ActivityIndicator />}
      <FlatList
        data={jobs}
        keyExtractor={(j) => j.id}
        refreshing={busy}
        onRefresh={load}
        contentContainerStyle={s.list}
        ListEmptyComponent={!busy && !loadError ? <Text style={s.muted}>No jobs assigned to {worker.name}.</Text> : null}
        renderItem={({ item }) => (
          <Pressable
            style={s.card}
            onPress={async () => {
              try {
                const r = await fetch(`${API}/jobs/${item.id}`);
                setDetail(jobDetailSchema.parse(await r.json()));
              } catch {
                Alert.alert("Unavailable", "Connect to open full job details.");
              }
            }}
          >
            <Text style={s.titleSmall}>{item.title}</Text>
            <Text style={s.badge}>{item.status.replace("_", " ")}</Text>
            <Text style={s.muted}>{item.address}</Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f4f6f8" },
  top: { backgroundColor: "#102a43", padding: 24 },
  topTitle: { color: "white", fontWeight: "700", fontSize: 26 },
  topSub: { color: "#bcccdc", marginTop: 4 },
  header: {
    padding: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "white",
  },
  body: { padding: 22, gap: 12 },
  workerRow: { flexDirection: "row", gap: 8, padding: 14 },
  chip: { padding: 10, borderRadius: 20, backgroundColor: "#d9e2ec" },
  chipActive: { backgroundColor: "#1677ff" },
  errorBox: { marginHorizontal: 14, padding: 14, borderRadius: 8, backgroundColor: "#fff0f0", gap: 6 },
  errorTitle: { color: "#a61b1b", fontWeight: "700" },
  errorText: { color: "#7d2b2b", fontSize: 12 },
  retry: { alignSelf: "flex-start", marginTop: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 6, backgroundColor: "#1677ff" },
  list: { padding: 14, gap: 10 },
  card: { backgroundColor: "white", padding: 18, borderRadius: 10, gap: 6 },
  title: { fontSize: 26, fontWeight: "700" },
  titleSmall: { fontSize: 18, fontWeight: "700" },
  heading: { fontSize: 18, fontWeight: "700", marginTop: 16 },
  muted: { color: "#627d98" },
  bold: { fontWeight: "600" },
  badge: { color: "#1677ff", fontWeight: "700" },
  link: { color: "#1677ff", fontSize: 17 },
  status: { color: "#627d98" },
  event: {
    borderLeftWidth: 3,
    borderLeftColor: "#1677ff",
    paddingLeft: 12,
    gap: 3,
  },
  input: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#ccd6df",
    padding: 13,
    borderRadius: 7,
    marginTop: 12,
  },
  actions: { gap: 10 },
  primary: {
    backgroundColor: "#1677ff",
    padding: 14,
    borderRadius: 7,
    alignItems: "center",
  },
  buttonText: { color: "white", fontWeight: "700" },
  cancel: {
    borderWidth: 1,
    borderColor: "#c53030",
    padding: 14,
    borderRadius: 7,
    alignItems: "center",
  },
  cancelText: { color: "#c53030", fontWeight: "700" },
});
