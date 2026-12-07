import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import axios from "axios";
import CodeEditor from "../components/CodeEditor";
import Navbar from "../components/Navbar";
import api from "../services/api";

interface Problem {
  id: string;
  title: string;
  difficulty: string;
  statement: string;
  sample_input: string;
  sample_output: string;
}

interface TestCaseResult {
  test: number;
  verdict: string;
  runtime_ms: number;
  message?: string;
}

const starterCode: Record<string, string> = {
  Python: `print("Hello, RunBox!")`,

  "C++": `#include <bits/stdc++.h>
using namespace std;

int main() {

    return 0;
}`,

  Java: `public class Main {
    public static void main(String[] args) {

    }
}`,
};

function Problem() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = Boolean(localStorage.getItem("access_token"));

  const [code, setCode] = useState(starterCode.Python);
  const [result, setResult] = useState<{
    verdict: string;
    passed: number;
    total: number;
    runtime_ms?: number;
    message?: string;
    test_results?: TestCaseResult[];
  } | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [hints, setHints] = useState<Array<{ text: string; source?: string }>>([]);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintError, setHintError] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [language, setLanguage] = useState("Python");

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

  useEffect(() => {
    const fetchProblem = async () => {
      try {
        const response = await api.get(`/problems/${id}`);
        if (response.data.error) {
          setProblem(null);
        } else {
          setProblem(response.data);
          setHints([]);
          setHintError("");
        }
      } catch (error) {
        console.error(error);
        setProblem(null);
      }
    };

    fetchProblem();
  }, [id]);

  useEffect(() => {
    setCode(starterCode[language]);
  }, [language]);

  const pollRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    return () => {
      if (pollRef.current !== null) {
        window.clearInterval(pollRef.current);
      }
      wsRef.current?.close();
    };
  }, []);

  const pollSubmission = (submissionId: number) => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
    }

    pollRef.current = window.setInterval(async () => {
      try {
        const res = await api.get(`/submissions/${submissionId}`);
        const data = res.data;
        setResult({
          verdict: data.verdict,
          passed: data.passed ?? 0,
          total: data.total ?? 0,
          runtime_ms: data.runtime_ms ?? undefined,
          message: data.message || undefined,
          test_results: data.test_results ?? [],
        });

        if (data.verdict !== "pending" && data.verdict !== "running") {
          if (pollRef.current !== null) {
            window.clearInterval(pollRef.current);
            pollRef.current = null;
          }
          setSubmitting(false);
        }
      } catch (err) {
        console.error(err);
        if (pollRef.current !== null) {
          window.clearInterval(pollRef.current);
          pollRef.current = null;
        }
        setSubmitting(false);
        setSubmitError("Failed to fetch judging status.");
      }
    }, 1000);
  };

  const watchSubmission = (submissionId: number) => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      pollSubmission(submissionId);
      return;
    }

    wsRef.current?.close();
    const ws = new WebSocket(
      `ws://localhost:8000/ws/submissions/${submissionId}?token=${encodeURIComponent(token)}`
    );
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setResult({
        verdict: data.verdict,
        passed: data.passed ?? 0,
        total: data.total ?? 0,
        runtime_ms: data.runtime_ms ?? undefined,
        message: data.message || undefined,
        test_results: data.test_results ?? [],
      });
      if (data.verdict !== "pending" && data.verdict !== "running") {
        setSubmitting(false);
        ws.close();
      }
    };

    ws.onerror = () => {
      ws.close();
      pollSubmission(submissionId); // fallback to Stage 3 polling
    };
  };

  const submitCode = async () => {
    if (!problem) return;
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    try {
      setResult({ verdict: "pending", passed: 0, total: 0 });
      setSubmitError("");
      setSubmitting(true);

      const response = await api.post("/submit", {
        problem_name: problem.id,
        language,
        code,
      });

      watchSubmission(response.data.submission_id);
    } catch (error) {
      console.error(error);
      setResult(null);
      setSubmitting(false);
      if (axios.isAxiosError(error) && error.response?.data?.detail) {
        setSubmitError(error.response.data.detail);
      } else {
        setSubmitError("Submission failed. Please try again.");
      }
    }
  };

  const requestHint = async () => {
    if (!problem) return;
    if (!isAuthenticated) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    try {
      setHintLoading(true);
      setHintError("");
      const response = await api.post(`/problems/${problem.id}/hint`, {
        language,
        code,
        verdict: result?.verdict,
        error_message: result?.message,
        previous_hints: hints.map((h) => h.text),
      });
      setHints((prev) => [
        ...prev,
        {
          text: response.data.hint,
          source: response.data.source,
        },
      ]);
    } catch (error) {
      console.error(error);
      if (axios.isAxiosError(error) && error.response?.data?.detail) {
        setHintError(error.response.data.detail);
      } else {
        setHintError("Failed to get hint. Please try again.");
      }
    } finally {
      setHintLoading(false);
    }
  };

  const difficultyStyles: Record<string, string> = {
    Easy: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
    Medium:
      "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
    Hard: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  };

  if (!problem) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
        <Navbar />
        <div className="flex items-center justify-center py-24">
          <h2 className="text-gray-500 dark:text-gray-400 text-lg">
            Loading...
          </h2>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <div className="py-10 px-4">
        <div className="max-w-3xl mx-auto bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-sm p-8">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              {problem.title}
            </h1>
            <span
              className={`text-xs font-semibold px-3 py-1 rounded-full ${
                difficultyStyles[problem.difficulty] ||
                "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
              }`}
            >
              {problem.difficulty}
            </span>
          </div>

          <hr className="border-gray-200 dark:border-gray-800 mb-6" />

          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
            Problem Statement
          </h2>
          <p className="text-gray-700 dark:text-gray-300 mb-6 whitespace-pre-line">
            {problem.statement}
          </p>

          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
            Sample Input
          </h2>
          <pre className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-sm text-gray-800 dark:text-gray-200 mb-6 overflow-x-auto">
            {problem.sample_input}
          </pre>

          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
            Sample Output
          </h2>
          <pre className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 text-sm text-gray-800 dark:text-gray-200 mb-6 overflow-x-auto">
            {problem.sample_output}
          </pre>

          <hr className="border-gray-200 dark:border-gray-800 mb-6" />

          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">
            Code
          </h2>
          <div className="mb-4">
            <label className="block mb-2 font-semibold text-gray-900 dark:text-gray-100">
              Language
            </label>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 rounded-lg px-3 py-2"
            >
              <option value="Python">Python</option>
              <option value="C++">C++</option>
              <option value="Java">Java</option>
            </select>
          </div>
          <CodeEditor code={code} setCode={setCode} language={language} />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={submitCode}
              disabled={submitting}
              className="bg-gray-900 hover:bg-gray-800 disabled:opacity-50 dark:bg-gray-100 dark:hover:bg-gray-300 text-white dark:text-gray-900 px-6 py-2.5 rounded-lg transition"
            >
              {submitting
                ? "Judging..."
                : isAuthenticated
                  ? "Submit"
                  : "Login to Submit"}
            </button>

            <button
              onClick={requestHint}
              disabled={hintLoading}
              className="border border-amber-300 dark:border-amber-700 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 px-4 py-2.5 rounded-lg text-sm font-medium transition"
            >
              {hintLoading
                ? "Thinking..."
                : hints.length > 0
                  ? "Get Next Hint"
                  : "Get AI Hint"}
            </button>
          </div>

          {hintError && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">
              {hintError}
            </p>
          )}

          {hints.length > 0 && (
            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  AI Hints ({hints.length})
                </span>
                <button
                  onClick={() => setHints([])}
                  className="text-xs text-amber-700 dark:text-amber-400 hover:underline"
                >
                  Clear
                </button>
              </div>
              {hints.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Hint #{idx + 1}
                    </span>
                    {item.source && (
                      <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                        {item.source}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-amber-950 dark:text-amber-100 whitespace-pre-line">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          )}

          {submitError && (
            <p className="mt-4 text-sm text-red-600 dark:text-red-400">
              {submitError}
            </p>
          )}

          <div className="mt-6">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Result
              </h2>
              {result ? (
                <div className="flex items-center gap-3">
                  <span
                    className={`text-sm font-semibold px-3 py-1 rounded-full ${
                      verdictStyles[result.verdict] ||
                      "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                    }`}
                  >
                    {verdictLabels[result.verdict] || result.verdict}
                  </span>
                  <span className="text-sm text-gray-600 dark:text-gray-300">
                    {result.passed} / {result.total} test cases passed
                  </span>
                </div>
              ) : (
                <p className="text-gray-400 dark:text-gray-500 text-sm">—</p>
              )}
            </div>

            {result?.message && (
              <pre className="mt-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-3 text-xs text-red-600 dark:text-red-400 overflow-x-auto whitespace-pre-wrap">
                {result.message}
              </pre>
            )}

            {result?.test_results && result.test_results.length > 0 && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {result.test_results.map((tc) => (
                  <div
                    key={tc.test}
                    className="flex items-center justify-between px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs"
                  >
                    <span className="font-medium text-gray-800 dark:text-gray-200">
                      Case #{tc.test}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-500 dark:text-gray-400">
                        {tc.runtime_ms}ms
                      </span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded-full ${
                          verdictStyles[tc.verdict] || "bg-gray-200 text-gray-700"
                        }`}
                      >
                        {tc.verdict}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Problem;
