import "server-only";
import { SeverityNumber } from "@opentelemetry/api-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";

const token = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
let warnedAboutMissingConfiguration = false;

function warnAboutMissingConfiguration(variable: "NEXT_PUBLIC_POSTHOG_KEY" | "NEXT_PUBLIC_POSTHOG_HOST") {
  if (warnedAboutMissingConfiguration || process.env.NODE_ENV === "production") return;
  warnedAboutMissingConfiguration = true;
  console.warn(
    `${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`,
  );
}

export const posthogLogProvider = (() => {
  if (!token) {
    warnAboutMissingConfiguration("NEXT_PUBLIC_POSTHOG_KEY");
    return null;
  }
  if (!host) {
    warnAboutMissingConfiguration("NEXT_PUBLIC_POSTHOG_HOST");
    return null;
  }

  let url: string;
  try {
    url = new URL("/i/v1/logs", host).toString();
  } catch {
    warnAboutMissingConfiguration("NEXT_PUBLIC_POSTHOG_HOST");
    return null;
  }

  return new LoggerProvider({
    resource: resourceFromAttributes({
      "service.name": "flimza-nextjs",
      "deployment.environment": process.env.NODE_ENV ?? "development",
    }),
    processors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url,
          timeoutMillis: 2000,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }),
      }),
    ],
  });
})();

type LogAttributes = Record<string, string | number | boolean>;
const posthogLogger = posthogLogProvider?.getLogger("flimza.posthog.logs");

export function emitPostHogLog(body: string, attributes: LogAttributes) {
  posthogLogger?.emit({
    severityNumber: SeverityNumber.INFO,
    body,
    attributes,
  });
}

export async function flushPostHogLogs() {
  await posthogLogProvider?.forceFlush().catch(() => {});
}

export function registerPostHogLogs() {
  return posthogLogProvider;
}
