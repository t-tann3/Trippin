import type { Trip } from "./types";

export function seedTrips(): Trip[] {
  return [
    {
      id: "lisbon",
      name: "Alfama long weekend",
      destination: "Lisbon",
      startDate: "2026-10-08",
      endDate: "2026-10-12",
      joinCode: "lisbon",
      members: [
        { id: "alex", name: "Alex", isYou: true },
        { id: "maya", name: "Maya" },
        { id: "jon", name: "Jon" },
        { id: "priya", name: "Priya" },
      ],
      // Ongoing expenses (apartment, meals, tickets) are parked.
      // expenses: [ { id: "lisbon-stay", ... }, { id: "lisbon-transit", ... }, ... ],
      expenses: [
        {
          id: "lisbon-bill",
          title: "Lisbon trip",
          amountCents: 120000,
          paidBy: "maya",
          splitAmong: ["alex", "maya", "jon", "priya"],
          category: "stay",
          date: "2026-10-08",
          note: "One bill for the trip",
        },
      ],
      settlements: [],
      notices: [],
      checkouts: [],
    },
    {
      id: "yosemite",
      name: "Cabin above the valley",
      destination: "Yosemite",
      startDate: "2027-06-04",
      endDate: "2027-06-07",
      joinCode: "yosemite",
      members: [
        { id: "alex", name: "Alex", isYou: true },
        { id: "sam", name: "Sam" },
        { id: "riley", name: "Riley" },
      ],
      // Ongoing expenses (cabin, groceries, gas) are parked.
      expenses: [
        {
          id: "yosemite-bill",
          title: "Yosemite trip",
          amountCents: 90000,
          paidBy: "sam",
          splitAmong: ["alex", "sam", "riley"],
          category: "stay",
          date: "2027-06-04",
          note: "One bill for the trip",
        },
      ],
      settlements: [],
      notices: [],
      checkouts: [],
    },
    {
      id: "tokyo",
      name: "Spring in the city",
      destination: "Tokyo",
      startDate: "2027-04-02",
      endDate: "2027-04-14",
      joinCode: "tokyo",
      members: [
        { id: "alex", name: "Alex", isYou: true },
        { id: "kenji", name: "Kenji" },
        { id: "hana", name: "Hana" },
      ],
      // Ongoing expense (flight deposits) is parked.
      expenses: [
        {
          id: "tokyo-bill",
          title: "Tokyo trip",
          amountCents: 180000,
          paidBy: "alex",
          splitAmong: ["alex", "kenji", "hana"],
          category: "transit",
          date: "2026-12-01",
          note: "One bill for the trip",
        },
      ],
      settlements: [],
      notices: [],
      checkouts: [],
    },
  ];
}
