import { http, HttpResponse } from "msw";
import { apiBaseUrl } from "@/features/auth/lib/auth-config";
import { server } from "@/test/server";

type Outcome = {
  // Answer with this status instead of storing the change.
  status?: number;
  // Hold the answer until this promise settles.
  until?: Promise<void>;
};

// A promise the test resolves when it chooses, such as to let a held request answer.
export const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

// The favourite endpoints as a small in-memory server. It stores marks like the real API, records the order of
// the writes, and counts how many were running at the same time. A test can queue an outcome for the next write.
export const serveFavoritesApi = (initial: number[] = []) => {
  const stored = new Set(initial);
  const writes: string[] = [];
  const outcomes: Outcome[] = [];
  let running = 0;
  let mostAtOnce = 0;

  const write = async (method: "PUT" | "DELETE", recipeId: number) => {
    const outcome = outcomes.shift() ?? {};
    running += 1;
    mostAtOnce = Math.max(mostAtOnce, running);
    writes.push(`${method} ${recipeId}`);

    try {
      await outcome.until;

      if (outcome.status !== undefined) {
        return new HttpResponse(null, { status: outcome.status });
      }

      if (method === "PUT") {
        stored.add(recipeId);
      } else {
        stored.delete(recipeId);
      }

      return new HttpResponse(null, { status: 204 });
    } finally {
      running -= 1;
    }
  };

  server.use(
    http.get(`${apiBaseUrl}/api/users/me/favorites`, () => HttpResponse.json([...stored])),
    http.put(`${apiBaseUrl}/api/users/me/favorites/:recipeId`, ({ params }) =>
      write("PUT", Number(params.recipeId)),
    ),
    http.delete(`${apiBaseUrl}/api/users/me/favorites/:recipeId`, ({ params }) =>
      write("DELETE", Number(params.recipeId)),
    ),
  );

  return {
    stored,
    writes,
    get mostAtOnce() {
      return mostAtOnce;
    },
    // The next write, in the order they reach the server, answers this way.
    queueOutcome: (outcome: Outcome) => outcomes.push(outcome),
  };
};
