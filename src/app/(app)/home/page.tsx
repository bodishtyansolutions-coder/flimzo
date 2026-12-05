import { redirect } from "next/navigation";

/** Home and the landing page are the same browse page. */
export default function HomePage() {
  redirect("/");
}
