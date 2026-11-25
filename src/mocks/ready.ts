const mocksEnabled = import.meta.env.VITE_ENABLE_MOCKS !== "false"

export const mocksReady: Promise<void> = mocksEnabled
  ? import("@/mocks/browser").then(async ({ worker }) => {
      await worker.start()
    })
  : Promise.resolve()

export { mocksEnabled }
