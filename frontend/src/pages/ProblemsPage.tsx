import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";
import { Link } from "react-router-dom";

interface Problem {
  id: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  status: "solved" | "attempted" | "none";
}

function Problems() {
  const [problems, setProblems] = useState<Problem[]>([]);

  useEffect(() => {
    fetchProblems();
  }, []);

  const fetchProblems = async () => {
    try {
      const userId = localStorage.getItem("user_id");
      const response = await api.get("/problems", {
        params: userId ? { user_id: Number(userId) } : {},
      });
      setProblems(response.data);
    } catch (error) {
      console.error(error);
    }
  };

  const difficultyStyles: Record<string, string> = {
    Easy: "text-green-600 dark:text-green-400",
    Medium: "text-yellow-600 dark:text-yellow-400",
    Hard: "text-red-600 dark:text-red-400",
  };

  const renderStatus = (status: Problem["status"]) => {
    if (status === "solved") {
      return <span className="text-green-600 dark:text-green-400 font-bold">✓</span>;
    }
    if (status === "attempted") {
      return <span className="text-red-600 dark:text-red-400 font-bold">✗</span>;
    }
    return <span className="text-gray-300 dark:text-gray-600">—</span>;
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar />

      <div className="max-w-3xl mx-auto mt-10 px-4">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-6">
          Problem Set
        </h1>

        {problems.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-12">
            No problems found.
          </p>
        ) : (
          <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden">
            {problems.map((problem, i) => (
              <div
                key={problem.id}
                className={`flex items-center justify-between px-5 py-3 ${
                  i !== problems.length - 1
                    ? "border-b border-gray-100 dark:border-gray-800"
                    : ""
                } hover:bg-gray-50 dark:hover:bg-gray-800 transition`}
              >
                <Link
                  to={`/problem/${problem.id}`}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  {problem.title}
                </Link>

                <div className="flex items-center gap-6">
                  <span
                    className={`text-xs font-semibold ${
                      difficultyStyles[problem.difficulty] ||
                      "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    {problem.difficulty}
                  </span>
                  {renderStatus(problem.status)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Problems;