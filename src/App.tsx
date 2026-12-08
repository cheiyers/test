import { useState } from "react";
import DeskApp from "./desk/DeskApp";
import { LandingPage } from "./landing/LandingPage";

function initialView(): "landing" | "desk" {
  if (typeof window === "undefined") return "landing";
  const hash = window.location.hash.replace(/^#/, "");
  const params = new URLSearchParams(window.location.search);
  if (hash === "desk" || params.get("desk") === "1") return "desk";
  return "landing";
}

export default function App() {
  const [view, setView] = useState<"landing" | "desk">(initialView);

  if (view === "landing") {
    return (
      <LandingPage
        onEnter={() => {
          window.location.hash = "desk";
          setView("desk");
        }}
      />
    );
  }

  return (
    <DeskApp
      onBackHome={() => {
        window.location.hash = "";
        setView("landing");
      }}
    />
  );
}
