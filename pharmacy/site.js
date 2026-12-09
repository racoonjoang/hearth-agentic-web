// Mounts this site's agent network in the page. The page works without it.

export class AssistantMount {
  static GREETING =
    "I can read the pharmacist's review, the flag, the proposed substitute and its stock, and the deadline. I cannot dispense or decide anything clinical: that stays with the pharmacist.";

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "The chat needs your own model key: add one under ⚙ AI model settings in the chat. The page above works without it."
        : "The assistant is connected to this page.";
      if (!needsKey) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = AssistantMount.GREETING;
      }
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. The page still works.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
