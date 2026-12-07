import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import api from "../services/api";

interface SubmissionSummary {
  submission_id: number;
  problem_name: string;
  problem_title: string;
  language: string | null;
  verdict: string;
  passed: number | null;
  total: number | null;
  created_at: string;
}

interface SubmissionDetail extends SubmissionSummary {
  code: string;
}

interface PlagiarismMatch {
  other_submission_id: number;
  username: string;
  similarity: number;
  flagged: boolean;
}

interface PlagiarismReport {
  submission_id: number;
  checked_count: number;
  max_similarity: number;
  flagged: boolean;
  matches: PlagiarismMatch[];
}

const verdictLabels: Record<string, string> = {
  pending: "Queued",
  running: "Judging...",
  AC: "Accepted",
  WA: "Wrong Answer",
  TLE: "Time Limit Exceeded",
  RE: "Runtime Error",
  CE: "Compilation Error",
};

const verdictStyles: Record<string, string> = {
  pending: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  running: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
  AC: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  WA: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  TLE: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
  RE: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  CE: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400",
};

function formatTimestamp(iso: string): string {
  if (!iso) return "—";
  const normalized = iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

function SubmissionsPage() {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<SubmissionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [plagiarism, setPlagiarism] = useState<PlagiarismReport | null>(null);
  const [plagiarismLoading, setPlagiarismLoading] = useState(false);
  const [plagiarismError, setPlagiarismError] = useState("");

  useEffect(() => {
    const fetchSubmissions = async () => {
      try {
        const response = await api.get("/submissions");
        setSubmissions(response.data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };

    fetchSubmissions();
  }, []);

  const openSubmission = async (submissionId: number) => {
    setDetailLoading(true);
    setPlagiarism(null);
    setPlagiarismError("");
    try {
      const response = await api.get(`/submissions/${submissionId}`);
      setSelected(response.data);
    } catch (error) {
      console.error(error);
    } finally {
      setDetailLoading(false);
    }
  };

  const closeModal = () => {
    setSelected(null);
    setPlagiarism(null);
    setPlagiarismError("");
  };

  const checkPlagiarism = async (submissionId: number) => {
    setPlagiarismLoading(true);
    setPlagiarismError("");
    try {
      const response = await api.get(`/submissions/${submissionId}/plagiarism`);
      setPlagiarism(response.data);
    } catch (error) {
      console.error(error);
      setPlagiarismError("Failed to run similarity check.");
    } finally {
      setPlagiarismLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <div className="max-w-4xl mx-auto mt-10 px-4 pb-12">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-6">
          Submission History
        </h1>

        {loading ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-12">
            Loading submissions...
          </p>
        ) : submissions.length === 0 ? (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-10 text-center">
            <p className="text-gray-500 dark:text-gray-400 mb-4">
              You haven&apos;t made any submissions yet.
            </p>
            <Link
              to="/"
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              Browse Problems
            </Link>
          </div>
        ) : (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-800 text-xs uppercase text-gray-500 dark:text-gray-400">
                  <th className="px-5 py-3">Problem</th>
                  <th className="px-5 py-3">Language</th>
                  <th className="px-5 py-3">Verdict</th>
                  <th className="px-5 py-3">Tests</th>
                  <th className="px-5 py-3">Submitted</th>
                  <th className="px-5 py-3 text-right">Code</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub, i) => (
                  <tr
                    key={sub.submission_id}
                    className={`${
                      i !== submissions.length - 1
                        ? "border-b border-gray-100 dark:border-gray-800"
                        : ""
                    } hover:bg-gray-50 dark:hover:bg-gray-800 transition`}
                  >
                    <td className="px-5 py-3">
                      <Link
                        to={`/problem/${sub.problem_name}`}
                        className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                      >
                        {sub.problem_title || sub.problem_name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-700 dark:text-gray-300">
                      {sub.language || "—"}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                          verdictStyles[sub.verdict] ||
                          "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                        }`}
                      >
                        {verdictLabels[sub.verdict] || sub.verdict}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-700 dark:text-gray-300">
                      {sub.passed !== null && sub.total !== null
                        ? `${sub.passed} / ${sub.total}`
                        : "—"}
                    </td>
                    <td className="px-5 py-3 text-sm text-gray-500 dark:text-gray-400">
                      {formatTimestamp(sub.created_at)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => openSubmission(sub.submission_id)}
                        className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(selected || detailLoading) && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-lg p-6 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading || !selected ? (
              <p className="text-gray-500 dark:text-gray-400 py-8 text-center">
                Loading submission...
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                      {selected.problem_title || selected.problem_name}
                    </h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                      {selected.language || "Unknown"} ·{" "}
                      {formatTimestamp(selected.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => checkPlagiarism(selected.submission_id)}
                      disabled={plagiarismLoading}
                      className="text-xs font-medium px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-50 hover:bg-purple-100 disabled:opacity-50 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-800 dark:text-purple-300 transition"
                    >
                      {plagiarismLoading ? "Checking..." : "Check Similarity"}
                    </button>
                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full ${
                        verdictStyles[selected.verdict] ||
                        "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                      }`}
                    >
                      {verdictLabels[selected.verdict] || selected.verdict}
                    </span>
                    {selected.passed !== null && selected.total !== null && (
                      <span className="text-sm text-gray-600 dark:text-gray-300">
                        {selected.passed} / {selected.total}
                      </span>
                    )}
                    <button
                      onClick={closeModal}
                      className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 text-lg font-bold px-2"
                      aria-label="Close"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {plagiarismError && (
                  <p className="mb-3 text-xs text-red-600 dark:text-red-400">
                    {plagiarismError}
                  </p>
                )}

                {plagiarism && (
                  <div
                    className={`mb-4 rounded-lg border p-3 text-xs ${
                      plagiarism.flagged
                        ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
                        : "border-gray-200 bg-gray-50 text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold mb-1">
                      <span>
                        {plagiarism.flagged
                          ? "High Similarity Flagged"
                          : "Similarity Check Clear"}
                      </span>
                      <span>
                        Max: {plagiarism.max_similarity}% ({plagiarism.checked_count}{" "}
                        checked)
                      </span>
                    </div>
                    {plagiarism.matches.length === 0 ? (
                      <p className="opacity-80">
                        No matches ≥ 50% found against other users&apos; accepted submissions.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1">
                        {plagiarism.matches.map((m) => (
                          <li
                            key={m.other_submission_id}
                            className="flex items-center justify-between"
                          >
                            <span>
                              User: <strong>{m.username}</strong> (Submission #
                              {m.other_submission_id})
                            </span>
                            <span className="font-semibold">
                              {m.similarity}%{m.flagged ? " · Flagged" : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <pre className="flex-1 overflow-auto bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-sm text-gray-800 dark:text-gray-200 font-mono">
                  <code>{selected.code}</code>
                </pre>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SubmissionsPage;
