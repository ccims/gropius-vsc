import { setTimeout as sleep } from "node:timers/promises";
import { exchangeDeviceCode, OAuthError } from "./oauth";
import type { DeviceRequest, Tokens } from "./oauth";

/** Demanded by RFC 8628 */
const SLOW_DOWN_MS = 5_000;

/**
 * Asks the login service until the user entered the code and decided
 *
 * @throws the reason of the signal if it is aborted
 */
export async function waitForApproval(url: string, device: DeviceRequest, signal: AbortSignal): Promise<Tokens> {
    let interval = device.intervalMs;
    while (Date.now() < device.expiresAt) {
        await sleep(interval, undefined, { signal });
        const answer = await exchangeDeviceCode(url, device.deviceCode).catch((error: unknown) => error);
        if (!(answer instanceof Error)) {
            return answer as Tokens;
        }
        // other errors are temporary, like a lost connection or too many requests
        if (answer instanceof OAuthError) {
            switch (answer.code) {
                case "authorization_pending":
                    break;
                case "slow_down":
                    interval += SLOW_DOWN_MS;
                    break;
                case "access_denied":
                    throw new Error("The sign-in was rejected in the browser");
                case "expired_token":
                    throw expired();
                default:
                    throw answer;
            }
        }
    }
    throw expired();
}

function expired(): Error {
    return new Error("The code has expired. Start the sign-in again");
}
