import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  insertMock,
  selectMock,
  deleteMock,
  fromMock,
  whereMock,
  limitMock,
  orderByMock,
  valuesMock,
  returningMock,
} = vi.hoisted(() => {
  const returningMock = vi.fn();
  const valuesMock = vi.fn();
  const insertMock = vi.fn();
  const deleteMock = vi.fn();
  const orderByMock = vi.fn();
  const limitMock = vi.fn();
  const whereMock = vi.fn();
  const fromMock = vi.fn();
  const selectMock = vi.fn();

  return {
    insertMock,
    selectMock,
    deleteMock,
    fromMock,
    whereMock,
    limitMock,
    orderByMock,
    valuesMock,
    returningMock,
  };
});

vi.mock("@/db/get-db", () => ({
  db: {
    insert: insertMock,
    select: selectMock,
    delete: deleteMock,
  },
}));

import {
  deleteRedirectById,
  findRedirectBySourcePath,
  insertRedirect,
  listRedirects,
  publicRedirect,
} from "./redirects.repository";

const redirect = {
  id: "redirect-1",
  sourcePath: "/old",
  targetPath: "/new",
  statusCode: 301,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("redirects repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    returningMock.mockResolvedValue([redirect]);
    valuesMock.mockReturnValue({ returning: returningMock });
    insertMock.mockReturnValue({ values: valuesMock });

    limitMock.mockResolvedValue([]);
    whereMock.mockReturnValue({ limit: limitMock });
    orderByMock.mockResolvedValue([]);
    fromMock.mockReturnValue({ where: whereMock, orderBy: orderByMock });
    selectMock.mockReturnValue({ from: fromMock });

    deleteMock.mockReturnValue({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{ id: redirect.id }]),
      }),
    });
  });

  it("only caches absence and falls back to live lookup on overflow", async () => {
    vi.stubEnv("POSTFORGE_SHOWCASE_DEPLOYMENT", "1");
    vi.stubEnv("POSTFORGE_THEME", "showcase");
    vi.stubEnv("POSTFORGE_SHOWCASE_IDLE", "1");
    try {
      fromMock.mockReturnValue({ limit: limitMock, where: whereMock });
      limitMock.mockResolvedValueOnce([{ path: "/old" }]).mockResolvedValueOnce([redirect]);
      expect(await publicRedirect("/missing")).toBeUndefined();
      expect(await publicRedirect("/other")).toBeUndefined();
      expect(await publicRedirect("/old")).toEqual(redirect);
      expect(await publicRedirect("/old")).toBeUndefined();
      expect(selectMock).toHaveBeenCalledTimes(3);
      await deleteRedirectById(redirect.id);
      limitMock.mockResolvedValueOnce(Array(2049).fill({ path: "/x" })).mockResolvedValueOnce([redirect]);
      expect(await publicRedirect("/old")).toEqual(redirect);
      expect(limitMock).toHaveBeenCalledWith(2049);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("insertRedirect returns the inserted row", async () => {
    await expect(
      insertRedirect({ sourcePath: "/old", targetPath: "/new", statusCode: 301 })
    ).resolves.toEqual(redirect);
    expect(valuesMock).toHaveBeenCalledWith({
      sourcePath: "/old",
      targetPath: "/new",
      statusCode: 301,
    });
  });

  it("findRedirectBySourcePath returns the first matching row", async () => {
    limitMock.mockResolvedValueOnce([redirect]);

    await expect(findRedirectBySourcePath("/old")).resolves.toEqual(redirect);
    expect(limitMock).toHaveBeenCalledWith(1);
  });

  it("listRedirects orders redirects by source path", async () => {
    orderByMock.mockResolvedValueOnce([redirect]);

    await expect(listRedirects()).resolves.toEqual([redirect]);
    expect(orderByMock).toHaveBeenCalled();
  });

  it("deleteRedirectById returns true when a row is deleted", async () => {
    await expect(deleteRedirectById("redirect-1")).resolves.toBe(true);
  });

  it("deleteRedirectById returns false when no row is deleted", async () => {
    deleteMock.mockReturnValueOnce({
      where: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([]),
      }),
    });

    await expect(deleteRedirectById("missing")).resolves.toBe(false);
  });
});
