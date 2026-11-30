import type { Metadata } from "next";

import Home from "../page";

/** The old address of the project list: the same page as the home page. */
export const metadata: Metadata = { title: "Work", alternates: { canonical: "/" } };

export default Home;
