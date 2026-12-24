/** Lower-case, accent-free text for search ("hien luong" finds "Hiền Lương"). Shared by server and client. */
export function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}
