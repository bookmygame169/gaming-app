import { describe, expect, it } from "vitest";
import { parseBrokerUrl, stationBrokerSettings } from "@/lib/stationBroker";

describe("parseBrokerUrl", () => {
  it("reads a TLS broker and defaults its port", () => {
    expect(parseBrokerUrl("mqtts://abc.example.cloud")).toEqual({
      host: "abc.example.cloud",
      port: 8883,
      useTls: true,
    });
  });

  it("keeps an explicit port", () => {
    expect(parseBrokerUrl("mqtt://127.0.0.1:1884")).toEqual({
      host: "127.0.0.1",
      port: 1884,
      useTls: false,
    });
  });

  it("refuses something that is not a URL", () => {
    expect(parseBrokerUrl("not a url")).toBeNull();
  });
});

describe("stationBrokerSettings", () => {
  const base = {
    MQTT_BROKER_URL: "mqtts://new.example.cloud:8883",
    MQTT_STATION_USERNAME: "stations",
    MQTT_STATION_PASSWORD: "pw",
    MQTT_USERNAME: "website",
    MQTT_PASSWORD: "site-pw",
  } as unknown as NodeJS.ProcessEnv;

  it("hands the PCs their own login, never the website's", () => {
    const result = stationBrokerSettings(base);
    expect(result).toEqual({
      ok: true,
      settings: { host: "new.example.cloud", port: 8883, useTls: true, username: "stations", password: "pw" },
    });
  });

  it("refuses rather than falling back to the website's login", () => {
    const result = stationBrokerSettings({ ...base, MQTT_STATION_PASSWORD: "" });
    expect(result.ok).toBe(false);
  });
});
