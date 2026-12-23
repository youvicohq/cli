import { InvalidArgumentError, Option } from "@commander-js/extra-typings";
import type { AssignableProjectRole, GuestProjectRole, Reference } from "@youvico/api";

export const guestRoles = [
    "PROJECT_MEMBER",
    "PROJECT_REVIEWER",
    "PROJECT_RESTRICTED_REVIEWER"
] as const satisfies readonly GuestProjectRole[];

export const assignableRoles = ["PROJECT_MANAGER", ...guestRoles] as const satisfies readonly AssignableProjectRole[];

// Shared options

export const nextOption = () => new Option("--next <cursor>", "cursor from page.next").conflicts("prev");
export const prevOption = () => new Option("--prev <cursor>", "cursor from page.prev");
export const yesOption = () => new Option("--yes", "skip the confirmation prompt");
export const clearDescriptionOption = () => new Option("--clear-description", "remove the description").conflicts("description");

// Argument parsers

export function parsePositiveInteger(value: string) {
    return parseInteger(value, 1, "must be a positive integer");
}

export function parseNonNegativeInteger(value: string) {
    return parseInteger(value, 0, "must be a non-negative integer");
}

function parseInteger(value: string, min: number, message: string) {
    const parsed = Number(value);

    if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < min) {
        throw new InvalidArgumentError(message);
    }

    return parsed;
}

export function parseHttpUrl(value: string) {
    if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
        throw new InvalidArgumentError("must be an http or https URL");
    }

    return value;
}

export function parseJsonObject(value: string) {
    try {
        const parsed: unknown = JSON.parse(value);

        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
        }
    }
    catch {
        // Reported below, together with JSON that is not an object.
    }

    throw new InvalidArgumentError("must be a JSON object");
}

/** Collects a repeatable ID option. */
export function collectReference(id: string, previous: Reference[] | undefined) {
    return [...previous ?? [], { id }];
}

export type MemberInput = {
    user: Reference;
    role: AssignableProjectRole;
};

/** Collects a repeatable `userId:role` option. */
export function collectMember(value: string, previous: MemberInput[] | undefined) {
    const [userId, role, ...rest] = value.split(":");

    if (!userId || !isAssignableRole(role) || rest.length > 0) {
        throw new InvalidArgumentError(`must be userId:role, where role is ${assignableRoles.join(", ")}`);
    }

    return [...previous ?? [], { user: { id: userId }, role }];
}

function isAssignableRole(value: string | undefined): value is AssignableProjectRole {
    return (assignableRoles as readonly (string | undefined)[]).includes(value);
}

// Request values

export function toReference(id: string | undefined) {
    return id === undefined ? undefined : { id };
}

/** `null` when the field is cleared, its value when set, and `undefined` when left alone. */
export function clearable<T>(value: T | undefined, clear: boolean | undefined) {
    return clear ? null : value;
}

/** Returns `changes`, or throws when every field was left alone. */
export function requireChanges<T extends object>(changes: T) {
    if (Object.values(changes).every(value => value === undefined)) {
        throw new Error("Nothing to change. Pass at least one option besides --id.");
    }

    return changes;
}

/** Resolves which one of several ID options, such as `--file` or `--project`, a command works on. */
export function requireTarget<Type extends string>(targets: Record<Type, string | undefined>) {
    for (const type in targets) {
        const id = targets[type];

        if (id !== undefined) {
            return { type, id };
        }
    }

    throw new Error(`Pass one of ${Object.keys(targets).map(type => `--${type}`).join(", ")}.`);
}
