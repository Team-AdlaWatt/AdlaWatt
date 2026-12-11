import { supabase } from "@/lib/supabase";
import {
  subscribeResilientChannel,
  type ResilientChannel,
} from "@/services/realtimeResubscribe";

jest.mock("@/lib/supabase", () => ({
  supabase: {
    channel: jest.fn(),
    getChannels: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

type TestChannel = {
  topic: string;
  on: jest.Mock;
  subscribe: jest.Mock;
};

const mockChannel = supabase.channel as jest.Mock;
const mockGetChannels = supabase.getChannels as jest.Mock;
const mockRemoveChannel = supabase.removeChannel as jest.Mock;

const flushPromises = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

describe("subscribeResilientChannel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRemoveChannel.mockResolvedValue("ok");
  });

  it("rebuilds an existing matching topic for the current owner", async () => {
    const existingChannel = {
      topic: "realtime:monitoring-user-1",
    };

    const rebuiltChannel: TestChannel = {
      topic: "realtime:monitoring-user-1",
      on: jest.fn(() => rebuiltChannel),
      subscribe: jest.fn(),
    };

    let registeredChannels = [existingChannel];

    mockGetChannels.mockImplementation(
      () => registeredChannels,
    );
    mockChannel.mockReturnValue(rebuiltChannel);
    mockRemoveChannel.mockImplementation(
      async (channel: unknown) => {
        registeredChannels = registeredChannels.filter(
          (registered) => registered !== channel,
        );
        return "ok";
      },
    );

    const onMonitoringChange = jest.fn();
    const onSubscribed = jest.fn();
    const onChannel = jest.fn();

    const subscription = subscribeResilientChannel({
      topic: "monitoring-user-1",
      label: "monitoring-user-1",
      build: (base: ResilientChannel) =>
        base.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "monitoring",
            filter: "user_id=eq.user-1",
          },
          onMonitoringChange,
        ),
      isAlive: () => true,
      onChannel,
      onSubscribed,
    });

    await flushPromises();

    expect(mockRemoveChannel).toHaveBeenCalledWith(
      existingChannel,
    );
    expect(mockChannel).toHaveBeenCalledWith(
      "monitoring-user-1",
    );
    expect(rebuiltChannel.on).toHaveBeenCalledWith(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "monitoring",
        filter: "user_id=eq.user-1",
      },
      onMonitoringChange,
    );
    expect(rebuiltChannel.subscribe).toHaveBeenCalledTimes(1);

    const registeredRealtimeHandler =
      rebuiltChannel.on.mock.calls[0][2];
    registeredRealtimeHandler({
      eventType: "UPDATE",
      new: {},
      old: {},
    });
    expect(onMonitoringChange).toHaveBeenCalledTimes(1);

    const subscribeStatusHandler =
      rebuiltChannel.subscribe.mock.calls[0][0];
    subscribeStatusHandler("SUBSCRIBED");
    expect(onSubscribed).toHaveBeenCalledTimes(1);

    subscription.stop();
  });
});
