import { useEffect, useMemo, useState } from "react";
import Editor from "@monaco-editor/react";
import axios from "axios";
import Navbar from "../components/Navbar";
import api from "../services/api";

type Tab = "dashboard" | "problems" | "users";

interface AdminStats {
  total_problems: number;
  total_users: number;
  total_submissions: number;
  accepted_submissions: number;
}

interface AdminProblemRow {
  id: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  test_case_count: number;
  submission_count: number;
}

interface TestCaseItem {
  input: string;
  expected: string;
}

interface ProblemFormState {
  id: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  statement: string;
  sample_input: string;
  sample_output: string;
  test_cases: TestCaseItem[];
}

interface AdminUserRow {
  id: number;
  username: string;
  name: string;
  email: string;
  country: string;
  is_admin: boolean;
  submission_count: number;
  created_at: string;
}

const emptyForm: ProblemFormState = {
  id: "",
  title: "",
  difficulty: "Easy",
  statement: "",
  sample_input: "",
  sample_output: "",
  test_cases: [{ input: "", expected: "" }],
};

const difficultyStyles: Record<string, string> = {
  Easy: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  Medium: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
  Hard: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
};

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function AdminPage() {
  const [selectedTab, setSelectedTab] = useState<Tab>("problems");
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [problems, setProblems] = useState<AdminProblemRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Table search, sort & pagination
  const [search, setSearch] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(0);
  const pageSize = 10;

  // Create / Edit problem form
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [form, setForm] = useState<ProblemFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [activeCaseIndex, setActiveCaseIndex] = useState(0);

  const isDark = document.documentElement.classList.contains("dark");
  const currentUserId = Number(localStorage.getItem("user_id") || "0");

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, problemsRes, usersRes] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/problems"),
        api.get("/admin/users"),
      ]);
      setStats(statsRes.data);
      setProblems(problemsRes.data);
      setUsers(usersRes.data);
    } catch (err) {
      console.error(err);
      if (axios.isAxiosError(err) && err.response?.data?.detail) {
        setError(err.response.data.detail);
      } else {
        setError("Failed to load admin data.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const [statsRes, problemsRes, usersRes] = await Promise.all([
          api.get("/admin/stats"),
          api.get("/admin/problems"),
          api.get("/admin/users"),
        ]);
        if (cancelled) return;
        setStats(statsRes.data);
        setProblems(problemsRes.data);
        setUsers(usersRes.data);
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        if (axios.isAxiosError(err) && err.response?.data?.detail) {
          setError(err.response.data.detail);
        } else {
          setError("Failed to load admin data.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = problems.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.difficulty.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) =>
      sortAsc ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title)
    );
  }, [problems, search, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filteredProblems.length / pageSize));
  const pagedProblems = filteredProblems.slice(
    page * pageSize,
    page * pageSize + pageSize
  );

  const openCreateForm = () => {
    setEditingId(null);
    setSlugTouched(false);
    setForm(emptyForm);
    setActiveCaseIndex(0);
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const openEditForm = async (problemId: string) => {
    setError("");
    setNotice("");
    try {
      const res = await api.get(`/admin/problems/${problemId}`);
      const data = res.data;
      setEditingId(problemId);
      setSlugTouched(true);
      setForm({
        id: data.id,
        title: data.title,
        difficulty: data.difficulty,
        statement: data.statement,
        sample_input: data.sample_input,
        sample_output: data.sample_output,
        test_cases:
          data.test_cases && data.test_cases.length > 0
            ? data.test_cases
            : [{ input: "", expected: "" }],
      });
      setActiveCaseIndex(0);
      setShowForm(true);
    } catch (err) {
      console.error(err);
      setError("Failed to load problem details.");
    }
  };

  const saveProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (editingId) {
        await api.put(`/admin/problems/${editingId}`, form);
        setNotice(`Updated problem "${form.title}".`);
      } else {
        await api.post("/admin/problems", form);
        setNotice(`Created problem "${form.title}".`);
      }
      setShowForm(false);
      await loadAll();
    } catch (err) {
      console.error(err);
      if (axios.isAxiosError(err) && err.response?.data?.detail) {
        setError(err.response.data.detail);
      } else {
        setError("Failed to save problem.");
      }
    } finally {
      setSaving(false);
    }
  };

  const deleteProblem = async (problemId: string) => {
    if (!window.confirm(`Delete problem "${problemId}" and all its test cases?`)) {
      return;
    }
    setError("");
    setNotice("");
    try {
      await api.delete(`/admin/problems/${problemId}`);
      setNotice(`Deleted problem "${problemId}".`);
      await loadAll();
    } catch (err) {
      console.error(err);
      setError("Failed to delete problem.");
    }
  };

  const toggleUserAdmin = async (user: AdminUserRow) => {
    setError("");
    setNotice("");
    try {
      await api.patch(`/admin/users/${user.id}/role`, {
        is_admin: !user.is_admin,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id ? { ...u, is_admin: !user.is_admin } : u
        )
      );
      setNotice(
        `${user.username} is now ${!user.is_admin ? "an admin" : "a regular user"}.`
      );
    } catch (err) {
      console.error(err);
      if (axios.isAxiosError(err) && err.response?.data?.detail) {
        setError(err.response.data.detail);
      } else {
        setError("Failed to update user role.");
      }
    }
  };

  const updateTestCase = (
    idx: number,
    field: keyof TestCaseItem,
    value: string
  ) => {
    setForm((prev) => ({
      ...prev,
      test_cases: prev.test_cases.map((tc, i) =>
        i === idx ? { ...tc, [field]: value } : tc
      ),
    }));
  };

  const addTestCase = () => {
    setForm((prev) => {
      const next = [...prev.test_cases, { input: "", expected: "" }];
      setActiveCaseIndex(next.length - 1);
      return { ...prev, test_cases: next };
    });
  };

  const removeTestCase = (idx: number) => {
    if (form.test_cases.length <= 1) return;
    setForm((prev) => {
      const next = prev.test_cases.filter((_, i) => i !== idx);
      setActiveCaseIndex((cur) => Math.min(cur, next.length - 1));
      return { ...prev, test_cases: next };
    });
  };

  const acRate =
    stats && stats.total_submissions > 0
      ? Math.round((stats.accepted_submissions / stats.total_submissions) * 100)
      : 0;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <div className="max-w-6xl mx-auto px-4 py-8 flex flex-col md:flex-row gap-6">
        {/* Sidebar */}
        <aside className="w-full md:w-52 shrink-0">
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-3 flex md:flex-col gap-2">
            {(["dashboard", "problems", "users"] as Tab[]).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setSelectedTab(tab);
                  setShowForm(false);
                }}
                className={`capitalize text-left px-4 py-2.5 rounded-lg text-sm font-medium transition ${
                  selectedTab === tab
                    ? "bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900"
                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </aside>

        {/* Main Panel */}
        <main className="flex-1 min-w-0">
          {error && (
            <div className="mb-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mb-4 rounded-lg border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-950/40 px-4 py-3 text-sm text-green-700 dark:text-green-300">
              {notice}
            </div>
          )}

          {loading ? (
            <p className="text-gray-500 dark:text-gray-400 py-12 text-center">
              Loading admin panel...
            </p>
          ) : selectedTab === "dashboard" && stats ? (
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">
                Admin Dashboard
              </h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5">
                  <p className="text-xs uppercase text-gray-500 dark:text-gray-400">
                    Problems
                  </p>
                  <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1">
                    {stats.total_problems}
                  </p>
                </div>
                <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5">
                  <p className="text-xs uppercase text-gray-500 dark:text-gray-400">
                    Users
                  </p>
                  <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1">
                    {stats.total_users}
                  </p>
                </div>
                <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5">
                  <p className="text-xs uppercase text-gray-500 dark:text-gray-400">
                    Submissions
                  </p>
                  <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1">
                    {stats.total_submissions}
                  </p>
                </div>
                <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-5">
                  <p className="text-xs uppercase text-gray-500 dark:text-gray-400">
                    Acceptance Rate
                  </p>
                  <p className="text-3xl font-bold text-green-600 dark:text-green-400 mt-1">
                    {acRate}%
                  </p>
                </div>
              </div>
            </div>
          ) : selectedTab === "problems" ? (
            showForm ? (
              <form
                onSubmit={saveProblem}
                className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-6 space-y-5"
              >
                <div className="flex items-center justify-between">
                  <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                    {editingId ? `Edit Problem: ${editingId}` : "Add New Problem"}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      value={form.title}
                      onChange={(e) => {
                        const title = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          title,
                          id:
                            !editingId && !slugTouched
                              ? slugify(title)
                              : prev.id,
                        }));
                      }}
                      placeholder="Two Sum"
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      ID / Slug
                    </label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingId)}
                      value={form.id}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setForm((prev) => ({ ...prev, id: e.target.value }));
                      }}
                      placeholder="two_sum"
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 disabled:opacity-60 text-gray-900 dark:text-gray-100 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Difficulty
                    </label>
                    <select
                      value={form.difficulty}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          difficulty: e.target.value as "Easy" | "Medium" | "Hard",
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Problem Statement
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={form.statement}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, statement: e.target.value }))
                    }
                    placeholder="Describe the problem, input format, and expected output..."
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Sample Input
                    </label>
                    <textarea
                      rows={3}
                      value={form.sample_input}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          sample_input: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Sample Output
                    </label>
                    <textarea
                      rows={3}
                      value={form.sample_output}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          sample_output: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm font-mono"
                    />
                  </div>
                </div>

                {/* Test Cases Builder */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Hidden Test Cases ({form.test_cases.length})
                    </label>
                    <button
                      type="button"
                      onClick={addTestCase}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition"
                    >
                      + Add Test Case
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-3">
                    {form.test_cases.map((_, idx) => (
                      <div key={idx} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveCaseIndex(idx)}
                          className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                            activeCaseIndex === idx
                              ? "bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900"
                              : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                          }`}
                        >
                          Case #{idx + 1}
                        </button>
                        {form.test_cases.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTestCase(idx)}
                            className="text-xs text-red-500 hover:text-red-700 px-1"
                            title="Remove test case"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {form.test_cases[activeCaseIndex] && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                          Input (Case #{activeCaseIndex + 1})
                        </p>
                        <div className="border border-gray-300 dark:border-gray-700 rounded-lg overflow-hidden">
                          <Editor
                            height="180px"
                            language="plaintext"
                            theme={isDark ? "vs-dark" : "vs-light"}
                            value={form.test_cases[activeCaseIndex].input}
                            onChange={(val) =>
                              updateTestCase(activeCaseIndex, "input", val || "")
                            }
                            options={{ minimap: { enabled: false }, fontSize: 13 }}
                          />
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                          Expected Output (Case #{activeCaseIndex + 1})
                        </p>
                        <div className="border border-gray-300 dark:border-gray-700 rounded-lg overflow-hidden">
                          <Editor
                            height="180px"
                            language="plaintext"
                            theme={isDark ? "vs-dark" : "vs-light"}
                            value={form.test_cases[activeCaseIndex].expected}
                            onChange={(val) =>
                              updateTestCase(
                                activeCaseIndex,
                                "expected",
                                val || ""
                              )
                            }
                            options={{ minimap: { enabled: false }, fontSize: 13 }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 disabled:opacity-50 dark:bg-gray-100 dark:hover:bg-gray-300 text-white dark:text-gray-900 text-sm font-medium transition"
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Save Changes"
                        : "Create Problem"}
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                    Problems ({filteredProblems.length})
                  </h1>
                  <div className="flex items-center gap-3">
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(0);
                      }}
                      placeholder="Filter by title, id, difficulty..."
                      className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-gray-100 w-64"
                    />
                    <button
                      onClick={openCreateForm}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition"
                    >
                      + Add New
                    </button>
                  </div>
                </div>

                <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                        <th className="px-5 py-3">ID</th>
                        <th className="px-5 py-3">
                          <button
                            onClick={() => setSortAsc((s) => !s)}
                            className="flex items-center gap-1 uppercase hover:text-gray-900 dark:hover:text-gray-100"
                          >
                            Title {sortAsc ? "↑" : "↓"}
                          </button>
                        </th>
                        <th className="px-5 py-3">Difficulty</th>
                        <th className="px-5 py-3">Test Cases</th>
                        <th className="px-5 py-3">Submissions</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedProblems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-5 py-8 text-center text-sm text-gray-500 dark:text-gray-400"
                          >
                            No problems match your filter.
                          </td>
                        </tr>
                      ) : (
                        pagedProblems.map((p, i) => (
                          <tr
                            key={p.id}
                            className={`${
                              i !== pagedProblems.length - 1
                                ? "border-b border-gray-100 dark:border-gray-800"
                                : ""
                            } hover:bg-gray-50 dark:hover:bg-gray-800/60`}
                          >
                            <td className="px-5 py-3 text-xs font-mono text-gray-500 dark:text-gray-400">
                              {p.id}
                            </td>
                            <td className="px-5 py-3 text-sm font-medium text-gray-900 dark:text-gray-100">
                              {p.title}
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                  difficultyStyles[p.difficulty] ||
                                  "bg-gray-100 text-gray-700"
                                }`}
                              >
                                {p.difficulty}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-sm text-gray-600 dark:text-gray-300">
                              {p.test_case_count}
                            </td>
                            <td className="px-5 py-3 text-sm text-gray-600 dark:text-gray-300">
                              {p.submission_count}
                            </td>
                            <td className="px-5 py-3 text-right space-x-3 text-xs font-medium">
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(p.id);
                                  setNotice(`Copied ID "${p.id}".`);
                                }}
                                className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
                              >
                                Copy ID
                              </button>
                              <button
                                onClick={() => openEditForm(p.id)}
                                className="text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => deleteProblem(p.id)}
                                className="text-red-600 dark:text-red-400 hover:underline"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between mt-4 text-sm text-gray-500 dark:text-gray-400">
                  <span>
                    Page {page + 1} of {pageCount}
                  </span>
                  <div className="space-x-2">
                    <button
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                      className="px-3 py-1 rounded-lg border border-gray-300 dark:border-gray-700 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                      disabled={page + 1 >= pageCount}
                      className="px-3 py-1 rounded-lg border border-gray-300 dark:border-gray-700 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )
          ) : (
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">
                Users ({users.length})
              </h1>
              <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                      <th className="px-5 py-3">Username</th>
                      <th className="px-5 py-3">Name</th>
                      <th className="px-5 py-3">Email</th>
                      <th className="px-5 py-3">Submissions</th>
                      <th className="px-5 py-3">Role</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u, i) => (
                      <tr
                        key={u.id}
                        className={`${
                          i !== users.length - 1
                            ? "border-b border-gray-100 dark:border-gray-800"
                            : ""
                        }`}
                      >
                        <td className="px-5 py-3 text-sm font-medium text-gray-900 dark:text-gray-100">
                          {u.username}
                        </td>
                        <td className="px-5 py-3 text-sm text-gray-600 dark:text-gray-300">
                          {u.name}
                        </td>
                        <td className="px-5 py-3 text-sm text-gray-500 dark:text-gray-400">
                          {u.email}
                        </td>
                        <td className="px-5 py-3 text-sm text-gray-600 dark:text-gray-300">
                          {u.submission_count}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                              u.is_admin
                                ? "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300"
                                : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                            }`}
                          >
                            {u.is_admin ? "Admin" : "User"}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => toggleUserAdmin(u)}
                            disabled={u.id === currentUserId && u.is_admin}
                            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-40"
                          >
                            {u.is_admin ? "Revoke Admin" : "Make Admin"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default AdminPage;
