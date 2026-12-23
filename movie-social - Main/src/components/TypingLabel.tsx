"use client";

import { useEffect, useState } from "react";

export default function TypingLabel({ name }: { name: string }) {
  const [dots, setDots] = useState(".");

  useEffect(() => {
    const frames = [".", "..", "..."];
    let index = 0;
    const timer = window.setInterval(() => {
      index = (index + 1) % frames.length;
      setDots(frames[index]);
    }, 400);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span className="text-xs text-gold">
      {name} is typing{dots}
    </span>
  );
}
