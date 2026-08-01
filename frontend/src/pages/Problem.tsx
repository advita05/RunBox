import { useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import CodeEditor from "../components/CodeEditor";
import api from "../services/api";

interface Problem {
  id: string;
  title: string;
  difficulty: string;
  statement: string;
  sample_input: string;
  sample_output: string;
}

function Problem() {
  const [code, setCode] = useState("");
  const { id } = useParams();
  const [result, setResult] = useState<{
    verdict: string;
    passed: number;
    total: number;
  } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [language, setLanguage] = useState("Python");

  const verdictLabels: Record<string, string> = {
    AC: "Accepted",
    WA: "Wrong Answer",
    TLE: "Time Limit Exceeded",
    RE: "Runtime Error",
    CE: "Compilation Error",
  };

  const verdictStyles: Record<string, string> = {
    AC: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
    WA: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
    TLE: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
    RE: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
    CE: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  };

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

  useEffect(() => {
    const fetchProblem = async () => {
      try {
        const response = await api.get(`/problems/${id}`);

        if (response.data.error) {
          setProblem(null);
        } else {
          setProblem(response.data);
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

  const submitCode = async () => {
    if (!problem) return;
    try {
      setResult(null);

      const response = await api.post("/submit", {
        user_id: Number(localStorage.getItem("user_id")),
        problem_name: problem.id,
        language,
        code,
      });

      setResult({
        verdict: response.data.verdict,
        passed: response.data.passed,
        total: response.data.total,
      });
    } catch (error) {
      console.error(error);
      setResult(null);
    }
  };

  const difficultyStyles: Record<string, string> = {
    Easy: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
    Medium: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
    Hard: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
  };

  if (!problem) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center">
        <h2 className="text-gray-500 dark:text-gray-400 text-lg">Loading...</h2>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 py-10 px-4">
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
        <CodeEditor code={code} setCode={setCode} />

        <button
          onClick={submitCode}
          className="mt-4 bg-gray-900 hover:bg-gray-800 dark:bg-gray-100 dark:hover:bg-gray-300 text-white dark:text-gray-900 px-6 py-2.5 rounded-lg transition"
        >
          Submit
        </button>

        <div className="flex items-center gap-3 mt-6 mb-2">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mt-6 mb-2">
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
            </div>
          ) : (
            <p className="text-gray-400 dark:text-gray-500 text-sm">—</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default Problem;