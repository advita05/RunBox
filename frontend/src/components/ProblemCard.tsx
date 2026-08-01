import { useNavigate } from "react-router-dom";

interface Problem {
  id: string;
  title: string;
  difficulty: string;
}

interface Props {
  problem: Problem;
}

function ProblemCard({ problem }: Props) {
  const navigate = useNavigate();

  return (
    <div
      onClick={() => navigate(`/problem/${problem.id}`)}
      style={{
        border: "1px solid #ddd",
        borderRadius: "10px",
        padding: "20px",
        marginBottom: "16px",
        cursor: "pointer",
        backgroundColor: "white",
      }}
    >
      <h2>{problem.title}</h2>

      <p>{problem.difficulty}</p>
    </div>
  );
}

export default ProblemCard;