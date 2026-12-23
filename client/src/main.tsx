import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource/bungee/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "./index.css";
import { startCloud } from "./lib/cloud";
import { startNative } from "./lib/native";

startCloud();
startNative();

createRoot(document.getElementById("root")!).render(<App />);
