/*
 * Vaidhyashala answers pre-booking questions from a "Pre-Booking Master". Vaidhyashala has no pre-booking plans, so
 * these hooks (called by the chat controller and the Chatbot Manager) simply use the team's AI Training knowledge.
 */
import { contextFor, search } from "./chat.training";

type Passage = Awaited<ReturnType<typeof contextFor>>["passages"][number];

export const aboutPreBooking = (_text: string) => false;

export const warmPreBooking = () => undefined;

export const knowledgeFor = async (question: string, _recent = ""): Promise<{ rules: string; passages: Passage[] }> => contextFor(question);

export const searchWithPreBooking = async (query: string): Promise<{ title: string; text: string; source?: "pre-booking" }[]> => search(query);
