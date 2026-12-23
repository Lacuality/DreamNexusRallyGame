import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { startCloud } from "./lib/cloud";

startCloud();

createRoot(document.getElementById("root")!).render(<App />);
