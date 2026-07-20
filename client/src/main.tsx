import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/im-fell-english"; // rustic UI serif
import "@fontsource/pirata-one"; // sinister in-game display
import { App } from "./ui/App.js";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
