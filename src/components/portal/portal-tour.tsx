"use client";
import { Tour, type TourStep } from "@/components/tour";
import { markCustomerTourSeen } from "@/app/portal/tour-actions";

const steps = (name: string, consultant: boolean): TourStep[] => [
  { title: `Welcome, ${name.split(" ")[0]}`, body: "This is where you follow your visa application and send us your documents. Here's a 30-second look around." },
  { target: "p-next", title: "Your next step", body: "Always shows the one thing to do now, such as uploading a document. When there's nothing for you to do, it says so." },
  { target: "p-documents", title: "Documents", body: "Upload what we need. A clear phone photo is fine. You'll see when each one is being checked, accepted, or needs a new copy." },
  { target: "p-progress", title: "Progress", body: "Every step of your visa, from documents to handing back your passport, plus messages from your consultant." },
  ...(consultant ? [{ target: "p-contact", title: "Your visa consultant", body: "Questions? Message them on WhatsApp, call or email straight from here." }] : []),
  { target: "p-help", title: "Help", body: "Answers to common questions and photo tips." },
  { target: "p-switch", title: "More than one visa?", body: "Switch between your applications here." },
  { target: "p-account", title: "Your account", body: "Change your password, sign out, or take this tour again." },
  { title: "That's it", body: "This page updates by itself, so you'll always see the latest from us." },
];

export function PortalTour({ firstTime, name, consultant }: { firstTime: boolean; name: string; consultant: boolean }) {
  return <Tour steps={steps(name, consultant)} firstTime={firstTime} onFinish={() => { markCustomerTourSeen(); }} label="Portal tour" />;
}
