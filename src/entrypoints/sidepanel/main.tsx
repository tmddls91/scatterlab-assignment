import { createRoot } from "react-dom/client";

function App() {
  return <p>zeta 대화방을 열면 이야기가 여기에 모여요</p>;
}

createRoot(document.getElementById("root")!).render(<App />);
