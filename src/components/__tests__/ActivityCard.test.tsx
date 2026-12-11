import React from "react";
import renderer, { act } from "react-test-renderer";

import ActivityCard from "@/components/ActivityCard";

type QueryResult = {
  data: unknown[] | null;
  error: { message: string } | null;
};

type MockQuery = {
  select: (columns: string) => MockQuery;
  eq: (column: string, value: string) => MockQuery;
  order: (
    column: string,
    options: { ascending: boolean },
  ) => MockQuery;
  limit: (count: number) => Promise<QueryResult>;
};

let queryResult: QueryResult = { data: [], error: null };

const mockQuery: MockQuery = {
  select: () => mockQuery,
  eq: () => mockQuery,
  order: () => mockQuery,
  limit: async () => queryResult,
};

jest.mock("@/lib/supabase", () => ({
  getAuthenticatedUserSafe: jest.fn(async () => ({
    id: "user-1",
  })),
  supabase: {
    from: jest.fn(() => mockQuery),
  },
}));

jest.mock("@/hooks/useTableRealtimeRefresh", () => ({
  useTableRealtimeRefresh: jest.fn(),
}));

jest.mock("@/components/ActivityLogCard", () => ({
  __esModule: true,
  default: ({
    item,
  }: {
    item: { id: string; title: string };
  }) =>
    require("react").createElement(
      "ActivityLogCardMock",
      { title: item.title },
    ),
}));

jest.mock("@/components/ui/AppText", () => ({
  __esModule: true,
  default: ({
    children,
  }: {
    children: React.ReactNode;
  }) => require("react").createElement("Text", null, children),
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

const makeActivity = () => ({
  act_id: "act-1",
  title: "Settings changed",
  description: "Theme updated",
  type: "info",
  created_at: "2026-12-10T00:00:00.000Z",
});

async function renderCard() {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<ActivityCard />);
    await Promise.resolve();
    await Promise.resolve();
  });
  return tree;
}

function renderedCards(tree: renderer.ReactTestRenderer) {
  return tree.root.findAll(
    (node) => (node.type as unknown) === "ActivityLogCardMock",
  );
}

describe("ActivityCard stale-while-revalidate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    queryResult = { data: [], error: null };
  });

  it("keeps rendered + last-known activity when a refresh query fails", async () => {
    queryResult = { data: [makeActivity()], error: null };
    const tree = await renderCard();
    expect(renderedCards(tree)).toHaveLength(1);
    expect(renderedCards(tree)[0].props.title).toBe(
      "Settings changed",
    );

    queryResult = {
      data: null,
      error: { message: "temporary network error" },
    };

    const realtime =
      jest.requireMock("@/hooks/useTableRealtimeRefresh")
        .useTableRealtimeRefresh as jest.Mock;
    const options = realtime.mock.calls[0][0] as {
      onRefresh: () => Promise<void>;
    };

    await act(async () => {
      await options.onRefresh();
    });

    expect(renderedCards(tree)).toHaveLength(1);
    expect(renderedCards(tree)[0].props.title).toBe(
      "Settings changed",
    );
  });

  it("renders no recent activity only after a successfully read empty snapshot", async () => {
    const tree = await renderCard();
    const out = JSON.stringify(tree.toJSON());
    expect(out).toContain("No recent activity.");
  });
});
