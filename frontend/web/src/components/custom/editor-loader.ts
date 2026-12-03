export const loadEditor = () => import("./job-editor");
export const warmEditor = () => {
  void loadEditor().catch(() => {});
};
