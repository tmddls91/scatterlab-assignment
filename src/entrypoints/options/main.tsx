import { createRoot } from "react-dom/client";
import "@/styles/tokens.css";
import "./options.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);
