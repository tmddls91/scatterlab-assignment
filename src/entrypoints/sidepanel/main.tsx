import { createRoot } from "react-dom/client";
import "@/styles/tokens.css";
import "@/ui/recap-view.css";
import "./panel.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(<App />);
