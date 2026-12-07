function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function splitForChat(text) {
  const cleaned = String(text || "").trim();
  if (!cleaned) {
    return [];
  }
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (paragraphs.length <= 1 || cleaned.length <= 380) {
    return [cleaned];
  }
  return [paragraphs[0], paragraphs.slice(1).join("\n\n")];
}

async function sendHumanizedBubbles(
  sock,
  jid,
  bubbles,
  onMessageSent,
  quotedMessage
) {
  const chunks = Array.isArray(bubbles)
    ? bubbles.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  let lastResult = null;

  for (let index = 0; index < chunks.length; index += 1) {
    const chunk = chunks[index];
    await sock.sendPresenceUpdate("composing", jid);
    const typingDelay = Math.min(3500, Math.max(700, chunk.length * 18));
    await sleep(randomBetween(Math.floor(typingDelay * 0.7), typingDelay));
    await sock.sendPresenceUpdate("paused", jid);
    const options =
      index === 0 && quotedMessage ? { quoted: quotedMessage } : undefined;
    lastResult = await sock.sendMessage(jid, { text: chunk }, options);
    if (typeof onMessageSent === "function") {
      onMessageSent(lastResult);
    }
    if (chunks.length > 1) {
      await sleep(randomBetween(350, 800));
    }
  }

  return lastResult;
}

async function sendHumanizedText(
  sock,
  jid,
  text,
  onMessageSent,
  quotedMessage
) {
  return sendHumanizedBubbles(
    sock,
    jid,
    splitForChat(text),
    onMessageSent,
    quotedMessage
  );
}

function createSequentialQueue() {
  const queues = new Map();

  return function enqueue(key, task) {
    const previous = queues.get(key) || Promise.resolve();
    const next = previous
      .catch(() => {})
      .then(task)
      .finally(() => {
        if (queues.get(key) === next) {
          queues.delete(key);
        }
      });
    queues.set(key, next);
    return next;
  };
}

module.exports = {
  createSequentialQueue,
  randomBetween,
  sendHumanizedBubbles,
  sendHumanizedText,
  sleep,
  splitForChat,
};
