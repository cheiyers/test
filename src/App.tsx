import { useState } from "react";
import DeskApp from "./desk/DeskApp";
import { LandingPage } from "./landing/LandingPage";

export default function App() {
  const [view, setView] = useState<"landing" | "desk">("landing");

  if (view === "landing") {
    return <LandingPage onEnter={() => setView("desk")} />;
  }

  return <DeskApp onBackHome={() => setView("landing")} />;
}
