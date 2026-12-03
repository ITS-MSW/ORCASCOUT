import { createFileRoute } from "@tanstack/react-router";
import { Profile } from "../components/custom/sections";

export const Route = createFileRoute("/sign-in")({ component: Profile });
