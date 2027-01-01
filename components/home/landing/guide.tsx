import { getImageProps, type StaticImageData } from "next/image";
import courseDesktop from "./guide/course-desktop.webp";
import coursePhone from "./guide/course-phone.webp";
import nextDesktop from "./guide/next-desktop.webp";
import nextPhone from "./guide/next-phone.webp";
import planDesktop from "./guide/plan-desktop.webp";
import planPhone from "./guide/plan-phone.webp";
import reviewDesktop from "./guide/review-desktop.webp";
import reviewPhone from "./guide/review-phone.webp";
import uploadDesktop from "./guide/upload-desktop.webp";
import uploadPhone from "./guide/upload-phone.webp";

interface Screenshot {
  desktop: StaticImageData;
  phone: StaticImageData;
  alt: string;
}

interface Step {
  title: string;
  sentence: string;
  screenshot: Screenshot;
}

const STEPS: Step[] = [
  {
    title: "Upload your\u00a0transcript",
    sentence:
      "Save your unofficial transcript from Minerva as a PDF, then choose that file to read it right in your\u00a0browser.",
    screenshot: {
      desktop: uploadDesktop,
      phone: uploadPhone,
      alt: "The import page with a Choose your transcript PDF button and three steps to save the PDF from Minerva.",
    },
  },
  {
    title: "Check what was read, then\u00a0save",
    sentence:
      "Look over every course, term and grade, remove anything that is wrong, then press Save to my\u00a0profile.",
    screenshot: {
      desktop: reviewDesktop,
      phone: reviewPhone,
      alt: "The review page listing 30 courses with their term, status, credits and grade, above a Save to my profile button.",
    },
  },
  {
    title: "See which courses you can\u00a0take",
    sentence:
      "Open a requirement to see the courses whose prerequisites you have met, then add them to your\u00a0plan.",
    screenshot: {
      desktop: nextDesktop,
      phone: nextPhone,
      alt: "The required computer engineering courses at 47 of 64 credits, with three courses the student can take in Fall 2027, each with an Add button.",
    },
  },
  {
    title: "Open a course\u00a0page",
    sentence:
      "See what a course covers, when it is offered, how students rate it and what it\u00a0unlocks.",
    screenshot: {
      desktop: courseDesktop,
      phone: coursePhone,
      alt: "The ECSE 335 Microelectronics page with its credits, term, rating, difficulty, reviews and description, and an Add to Fall 2027 button.",
    },
  },
  {
    title: "View your plan, term\u00a0by\u00a0term to\u00a0graduation",
    sentence:
      "Your past, current and planned terms line up on one path that ends at\u00a0graduation.",
    screenshot: {
      desktop: planDesktop,
      phone: planPhone,
      alt: "The plan with a path of terms toward graduation in Winter 2028, open on the four courses planned for Fall 2027.",
    },
  },
];

const DISPLAY = "font-display tracking-[-0.02em] [font-stretch:112.5%]";

export function Guide() {
  return (
    <section
      aria-labelledby="guide-title"
      className="mx-auto w-full max-w-page px-8 pt-8 pb-16 max-md:px-4 max-md:pt-0 max-md:pb-8"
    >
      <h2
        id="guide-title"
        className={`${DISPLAY} text-center font-extrabold text-[44px] leading-[50px] max-md:text-[32px] max-md:leading-[38px]`}
      >
        Five steps from transcript to&nbsp;graduation
      </h2>
      <ol className="mt-16 flex flex-col gap-24 max-[1180px]:gap-20 max-md:mt-10 max-md:gap-14">
        {STEPS.map((step) => (
          <li
            key={step.title}
            className="grid grid-cols-[18rem_minmax(0,1fr)] items-start gap-12 max-[1180px]:grid-cols-[minmax(0,1fr)] max-[1180px]:gap-6 max-md:gap-5"
          >
            <div className="sticky top-28 max-[1180px]:static">
              <h3
                className={`${DISPLAY} text-balance font-bold text-[28px] leading-[34px] max-md:text-[24px] max-md:leading-[30px]`}
              >
                {step.title}
              </h3>
              <p className="mt-3 max-w-reading text-pretty text-[16px] text-fg-muted leading-6 max-md:mt-2">
                {step.sentence}
              </p>
            </div>
            <Picture {...step.screenshot} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function Picture({ desktop, phone, alt }: Screenshot) {
  const { props: wide } = getImageProps({
    src: desktop,
    alt,
    sizes:
      "(min-width: 1264px) 864px, (min-width: 1181px) calc(100vw - 25rem), calc(100vw - 4rem)",
  });
  const { props: narrow } = getImageProps({
    src: phone,
    alt,
    sizes: "(min-width: 448px) 416px, calc(100vw - 2rem)",
  });
  return (
    <picture className="block max-md:mx-auto max-md:w-full max-md:max-w-[26rem]">
      <source
        media="(min-width: 768px)"
        srcSet={wide.srcSet}
        sizes={wide.sizes}
        width={wide.width}
        height={wide.height}
      />
      <img
        {...narrow}
        alt={alt}
        className="h-auto w-full rounded-xl bg-page shadow-[0_24px_48px_-20px_rgb(23_32_54/0.3),0_0_0_1px_rgb(23_32_54/0.08)]"
      />
    </picture>
  );
}
