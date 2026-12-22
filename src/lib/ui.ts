type Message = {
    title: string;
    body?: string;
    hints?: string[];
};

function color(stream: NodeJS.WriteStream, code: number, text: string) {
    const enabled = stream.isTTY && process.env.NO_COLOR === undefined && process.env.TERM !== "dumb";
    return enabled ? `\u001B[${code}m${text}\u001B[0m` : text;
}

function format(heading: string, { body, hints = [] }: Message) {
    return [
        heading,
        ...body ? ["", body] : [],
        ...hints.length > 0 ? ["", ...hints.map(hint => `• ${hint}`)] : []
    ].join("\n");
}

export function formatSuccess(message: Message) {
    return format(color(process.stdout, 32, `✅ ${message.title}`), message);
}

export function formatWarning(message: Message) {
    return format(color(process.stdout, 33, `⚠️  ${message.title}`), message);
}

export function formatFailure(message: Message) {
    return format(color(process.stderr, 31, `❌ ${message.title}`), message);
}

export function formatCancelled() {
    return "↩️  Cancelled. No changes were made.";
}
