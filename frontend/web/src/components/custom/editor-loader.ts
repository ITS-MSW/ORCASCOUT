export const loadEditor = () => import("./job-editor");
export const loadDetails = () => import("./job-details");
export const warmEditor = () => {
  void loadEditor().catch(() => {});
};
export const warmDetails = () => {
  void loadDetails().catch(() => {});
};
