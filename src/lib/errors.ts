import { YouvicoError } from "@youvico/api";

import { formatFailure } from "./ui.js";

export const AUTH_HINTS = [
    "Run: youvico auth login",
    "Or set: YOUVICO_API_KEY"
];

/** The user declined or left a prompt. */
export class CancelledError extends Error {
}

const NETWORK_ERROR_CODES = new Set([
    "ETIMEDOUT",
    "ECONNRESET",
    "ECONNREFUSED",
    "ENOTFOUND",
    "EAI_AGAIN"
]);

export function formatError(error: unknown) {
    if (error instanceof YouvicoError) {
        return formatFailure({
            title: apiErrorTitle(error.status),
            body: error.message,
            hints: [
                ...error.code ? [`Code: ${error.code}`] : [],
                ...error.details ? [`Details: ${JSON.stringify(error.details)}`] : [],
                ...error.requestId ? [`Request ID: ${error.requestId}`] : [],
                ...error.status === 401 ? AUTH_HINTS : []
            ]
        });
    }

    if (isNetworkError(error)) {
        return formatFailure({
            title: "Network error",
            body: "The connection timed out or could not reach YouViCo.",
            hints: [
                "Check your connection",
                "Verify the configured base URL: youvico config get",
                "Increase the timeout: youvico config set --timeout-ms 60000"
            ]
        });
    }

    return formatFailure({
        title: "Command failed",
        body: error instanceof Error && error.message ? error.message : String(error)
    });
}

function apiErrorTitle(status: number) {
    switch (status) {
        case 401: return "Authentication failed";
        case 403: return "Request forbidden";
        case 429: return "Rate limit exceeded";
        default: return "API request failed";
    }
}

function isNetworkError(error: unknown) {
    if (!(error instanceof Error)) {
        return false;
    }

    // The SDK aborts a request that exceeds its timeout, and fetch wraps socket errors in `cause`.
    const code = (error as NodeJS.ErrnoException).code ?? (error.cause as NodeJS.ErrnoException | undefined)?.code;
    return ["AbortError", "TimeoutError"].includes(error.name) || error.message === "fetch failed" || (code !== undefined && NETWORK_ERROR_CODES.has(code));
}
