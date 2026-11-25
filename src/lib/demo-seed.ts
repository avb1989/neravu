// Demo data for pilots and the seed script: two PGs, tenants with a mix of paid / late / on notice,
// expenses, a caretaker, leads, a complaint and someone waiting to join. Only ever touches one owner.
import type { PrismaClient } from "../generated/prisma/client";

// Any client: the app's (which leaves photos out of queries) or the seed script's plain one.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PrismaClient<never, any>;
import bcrypt from "bcryptjs";
import { duePeriods } from "./billing";
import { addDays, today } from "./dates";
import { bedLabels, fmtPeriod } from "./format";

export const DEMO_STAFF_PHONE = "9000012345";
export const DEMO_STAFF_PASSWORD = "ramesh123";

/** Remove everything this owner has entered, keeping the account itself (so the person stays logged in). */
export async function clearOwnerData(db: Db, ownerId: string) {
  const where = { ownerId };
  await db.pendingExpense.deleteMany({ where });
  await db.paymentClaim.deleteMany({ where });
  await db.bankCredit.deleteMany({ where });
  await db.tenantRequest.deleteMany({ where });
  await db.joinRequest.deleteMany({ where });
  await db.lead.deleteMany({ where });
  await db.complaint.deleteMany({ where });
  await db.reminderLog.deleteMany({ where });
  await db.electricityBill.deleteMany({ where });
  await db.expense.deleteMany({ where });
  await db.tenant.deleteMany({ where });
  await db.careEntry.deleteMany({ where });
  await db.pendingCare.deleteMany({ where });
  await db.checklist.deleteMany({ where });
  await db.asset.deleteMany({ where });
  await db.recurringJob.deleteMany({ where });
  await db.property.deleteMany({ where });
  await db.staff.deleteMany({ where });
}

/** Fill an (empty) owner account with realistic demo data. */
export async function fillDemo(db: Db, ownerId: string) {
  const owner = { id: ownerId };
  const props = [
    {
      name: "Banyan Nest Men's PG",
      address: "14th Cross, HSR Layout",
      city: "Bengaluru",
      rooms: [
        ["101", "1", 2, 9000],
        ["102", "1", 3, 7500],
        ["201", "2", 1, 13000],
        ["202", "2", 2, 9000],
      ],
    },
    {
      name: "Marigold Women's Hostel",
      address: "Near Metro, Kothrud",
      city: "Pune",
      rooms: [
        ["A1", "G", 2, 8500],
        ["A2", "G", 2, 8500],
        ["B1", "1", 3, 7000],
      ],
    },
  ] as const;

  const beds: { id: string; propertyId: string; rent: number }[] = [];
  for (const p of props) {
    const property = await db.property.create({
      data: {
        ownerId: owner.id,
        name: p.name,
        address: p.address,
        city: p.city,
        createdAt: addDays(today(), -90),
      }, // added a while ago, so empty beds have been empty for a while
    });
    for (const [number, floor, sharing, rent] of p.rooms) {
      const room = await db.room.create({
        data: {
          propertyId: property.id,
          number,
          floor,
          sharing,
          rent,
          beds: { create: bedLabels(sharing).map((label) => ({ label })) },
        },
        include: { beds: true },
      });
      for (const b of room.beds)
        beds.push({ id: b.id, propertyId: property.id, rent });
    }
  }

  // A spare room in the first property: empty beds for the sample "already live here" forms below.
  const extra = await db.room.create({
    data: {
      propertyId: beds[0].propertyId,
      number: "301",
      floor: "3",
      sharing: 3,
      rent: 8000,
      beds: { create: bedLabels(3).map((label) => ({ label })) },
    },
    include: { beds: true },
  });
  for (const b of extra.beds)
    beds.push({ id: b.id, propertyId: beds[0].propertyId, rent: 8000 });

  const now = today();
  const people: [
    string,
    string,
    number,
    "paid" | "partial" | "late" | "notice",
  ][] = [
    ["Arjun Mehta", "9845011122", 150, "paid"],
    ["Rohit Kulkarni", "9845011123", 95, "partial"],
    ["Imran Sheikh", "9845011124", 70, "late"],
    ["Karthik Iyer", "9845011125", 200, "paid"],
    ["Vikram Singh", "9845011126", 40, "paid"],
    ["Nikhil Joshi", "9845011127", 120, "notice"],
    ["Ananya Deshpande", "9822011128", 180, "paid"],
    ["Sneha Patil", "9822011129", 60, "late"],
    ["Priya Nair", "9822011130", 130, "paid"],
    ["Fatima Khan", "9822011131", 25, "partial"],
  ];
  // Fill beds in a mixed order so each property has some vacancies.
  const order = [0, 1, 2, 4, 5, 7, 8, 9, 10, 12];
  for (let i = 0; i < people.length; i++) {
    const [name, phone, daysAgo, pattern] = people[i];
    const bed = beds[order[i]];
    const moveIn = addDays(now, -daysAgo);
    const dueDay = Math.min(moveIn.getUTCDate(), 28);
    // One tenant pays less than the room rate, and one has a small deposit: both are things the Money watch points out.
    const rent = i === 4 ? bed.rent - 1000 : bed.rent;
    const deposit = i === 2 ? Math.round(bed.rent / 2) : bed.rent * 2;
    const tenant = await db.tenant.create({
      data: {
        ownerId: owner.id,
        propertyId: bed.propertyId,
        bedId: bed.id,
        name,
        phone,
        occupation: i % 2 ? "Software engineer" : "Student",
        idType: "Aadhaar",
        idNumber: `XXXX XXXX ${String(4000 + i * 37)}`,
        emergencyName: "Parent",
        emergencyPhone: "9000000000",
        monthlyRent: rent,
        deposit,
        rentDueDay: dueDay,
        moveInDate: moveIn,
        status: pattern === "notice" ? "NOTICE" : "ACTIVE",
        noticeDate: pattern === "notice" ? addDays(now, -5) : null,
        moveOutDate: pattern === "notice" ? addDays(now, 25) : null,
      },
    });
    await db.charge.create({
      data: {
        tenantId: tenant.id,
        type: "DEPOSIT",
        description: "Security deposit",
        amount: deposit,
        dueDate: moveIn,
      },
    });
    const periods = duePeriods({ moveIn, dueDay, asOf: now });
    await db.charge.createMany({
      data: periods.map((p) => ({
        tenantId: tenant.id,
        type: "RENT",
        period: p.period,
        description: `Rent for ${fmtPeriod(p.period)}`,
        amount: rent,
        dueDate: p.dueDate,
      })),
    });
    // Deposit + first month at move-in.
    await db.payment.create({
      data: {
        tenantId: tenant.id,
        amount: deposit + rent,
        paidOn: moveIn,
        method: "UPI",
        reference: `UPI${100200 + i}`,
      },
    });
    const later = periods.slice(1);
    const payCount =
      pattern === "late"
        ? Math.max(0, later.length - 2)
        : pattern === "partial"
          ? later.length - 1
          : later.length;
    for (let k = 0; k < payCount; k++) {
      await db.payment.create({
        data: {
          tenantId: tenant.id,
          amount: rent,
          paidOn: addDays(later[k].dueDate, k % 3),
          method: k % 4 === 3 ? "CASH" : "UPI",
          reference: k % 4 === 3 ? null : `UPI${300400 + i * 10 + k}`,
        },
      });
    }
    if (pattern === "partial" && later.length) {
      await db.payment.create({
        data: {
          tenantId: tenant.id,
          amount: Math.round(rent / 2),
          paidOn: later.at(-1)!.dueDate,
          method: "UPI",
        },
      });
    }
  }

  // Someone who moved out 20 days ago without paying the last two months: money that is slipping away.
  {
    const bed = beds[3];
    const moveIn = addDays(now, -110);
    const left = await db.tenant.create({
      data: {
        ownerId: owner.id,
        propertyId: bed.propertyId,
        bedId: bed.id,
        name: "Deepak Rao",
        phone: "9845011140",
        occupation: "Software engineer",
        idType: "Aadhaar",
        idNumber: "XXXX XXXX 5521",
        emergencyName: "Parent",
        emergencyPhone: "9000000000",
        monthlyRent: bed.rent,
        deposit: bed.rent,
        rentDueDay: Math.min(moveIn.getUTCDate(), 28),
        moveInDate: moveIn,
        status: "MOVED_OUT",
        moveOutDate: addDays(now, -20),
      },
    });
    const ps = duePeriods({
      moveIn,
      dueDay: Math.min(moveIn.getUTCDate(), 28),
      asOf: addDays(now, -20),
    });
    await db.charge.createMany({
      data: ps.map((p) => ({
        tenantId: left.id,
        type: "RENT",
        period: p.period,
        description: `Rent for ${fmtPeriod(p.period)}`,
        amount: bed.rent,
        dueDate: p.dueDate,
      })),
    });
    await db.charge.create({
      data: {
        tenantId: left.id,
        type: "DEPOSIT",
        description: "Security deposit",
        amount: bed.rent,
        dueDate: moveIn,
      },
    });
    await db.payment.create({
      data: {
        tenantId: left.id,
        amount: bed.rent * 2,
        paidOn: moveIn,
        method: "UPI",
        reference: "UPI100999",
      },
    });
    for (const p of ps.slice(1, -2))
      await db.payment.create({
        data: {
          tenantId: left.id,
          amount: bed.rent,
          paidOn: p.dueDate,
          method: "UPI",
          reference: `UPI55${p.period.replace("-", "")}`,
        },
      });
  }

  const propertyIds = [...new Set(beds.map((b) => b.propertyId))];
  const expenseTemplates: [string, number, string][] = [
    ["Groceries", 18000, "Monthly groceries"],
    ["Staff salary", 24000, "Cook and housekeeping"],
    ["Electricity", 9500, "BESCOM / MSEDCL bill"],
    ["Internet & TV", 1800, "Broadband"],
    ["Water", 2500, "Tanker water"],
    ["Diesel (generator)", 2200, "Generator diesel, 25 L"],
    ["Cooking gas", 1900, "2 commercial cylinders"],
    ["Daily fresh", 6500, "Weekly vegetables and milk"],
  ];
  for (let m = 0; m < 4; m++) {
    for (const [pi, pid] of propertyIds.entries()) {
      for (const [ti, [category, amount, note]] of expenseTemplates.entries()) {
        await db.expense.create({
          data: {
            ownerId: owner.id,
            propertyId: pid,
            category,
            amount: Math.round(
              amount * (pi ? 0.7 : 1) * (0.9 + ((m + ti) % 3) * 0.08),
            ),
            spentOn: addDays(now, -m * 30 - ti * 3 - 1),
            note,
          },
        });
      }
    }
  }

  // A caretaker, with some cash he collected and has not handed over yet.
  await db.staff.deleteMany({ where: { phone: DEMO_STAFF_PHONE } });
  const staff = await db.staff.create({
    data: {
      ownerId,
      name: "Ramesh",
      phone: DEMO_STAFF_PHONE,
      passwordHash: await bcrypt.hash(DEMO_STAFF_PASSWORD, 10),
    },
  });
  const someone = await db.tenant.findFirst({
    where: { ownerId, status: "ACTIVE" },
    orderBy: { name: "asc" },
  });
  if (someone) {
    await db.payment.create({
      data: {
        tenantId: someone.id,
        amount: 1500,
        paidOn: addDays(now, -9),
        method: "CASH",
        note: "Part payment",
        recordedByStaffId: staff.id,
        recordedByName: staff.name,
      },
    });
    await db.payment.create({
      data: {
        tenantId: someone.id,
        amount: 2700,
        paidOn: addDays(now, -6),
        method: "CASH",
        note: "Part payment",
        recordedByStaffId: staff.id,
        recordedByName: staff.name,
      },
    });
  }
  // A UPI ID so My PG links show the Pay button, and one tenant who says they paid (Option A).
  await db.owner.update({
    where: { id: ownerId },
    data: {
      upiId: "lakshmi.demo@okhdfc",
      paymentMode: "UPI",
      payConfirm: "OWNER",
    },
  });
  const late = await db.tenant.findFirst({
    where: { ownerId, name: "Sneha Patil" },
  });
  if (late) {
    await db.tenant.update({
      where: { id: late.id },
      data: { payCode: 7, payClaimedAt: now },
    });
    await db.paymentClaim.create({
      data: {
        ownerId,
        tenantId: late.id,
        amount: 8500,
        paise: 7,
        utr: "412398765432",
      },
    });
  }
  // Enquiries from the QR code, a complaint and a new joiner waiting for approval.
  const firstProperty = propertyIds[0];
  await db.lead.createMany({
    data: [
      {
        ownerId,
        propertyId: firstProperty,
        name: "Suresh Gowda",
        phone: "9811122233",
        note: "Single room from next month",
        source: "QR",
        want: "CALLBACK",
      },
      {
        ownerId,
        propertyId: firstProperty,
        name: "Kiran Rao",
        phone: "9811122234",
        note: "2-sharing, near office",
        source: "QR",
        want: "INFO",
        status: "CONTACTED",
      },
    ],
  });
  if (someone) {
    await db.complaint.create({
      data: {
        ownerId,
        tenantId: someone.id,
        propertyId: someone.propertyId,
        title: "Geyser not heating",
        details: "Bathroom on 2nd floor",
      },
    });
    // Repairs that keep coming back: the Money watch asks "repair or replace?".
    const repairs: [string, number, number][] = [
      ["AC not cooling", 3500, 150],
      ["AC gas leak", 4200, 80],
      ["AC making noise again", 3800, 15],
      ["Fridge not cooling", 9000, 120],
      ["Fridge compressor stopped", 6200, 25],
      ["Fan noise", 600, 10],
    ];
    for (const [title, cost, ago] of repairs) {
      await db.complaint.create({
        data: {
          ownerId,
          tenantId: someone.id,
          propertyId: someone.propertyId,
          title,
          status: "RESOLVED",
          actualCost: cost,
          completedAt: addDays(now, -ago + 1),
          resolvedAt: addDays(now, -ago + 1),
          createdAt: addDays(now, -ago),
        },
      });
    }
  }
  // Vegetable bills with quantities, for the groceries tip (what was paid per kg).
  for (const [ago, lines] of [
    [
      9,
      [
        ["Onion", 30, 2340],
        ["Potato", 15, 600],
      ],
    ],
    [
      23,
      [
        ["Onion", 20, 1580],
        ["Tomato", 12, 840],
      ],
    ],
  ] as [number, [string, number, number][]][]) {
    await db.expense.create({
      data: {
        ownerId,
        propertyId: propertyIds[0],
        category: "Daily fresh",
        amount: lines.reduce((s, l) => s + l[2], 0),
        spentOn: addDays(now, -ago),
        note: "Vegetables",
        items: {
          create: lines.map(([name, quantity, amount]) => ({
            name,
            quantity,
            amount,
          })),
        },
      },
    });
  }
  // A routine job that is long overdue, for PG Tips.
  await db.recurringJob.create({
    data: {
      ownerId,
      title: "Clean the water tank",
      everyDays: 90,
      nextDue: addDays(now, -70),
      lastDone: addDays(now, -160),
      category: "OTHER",
    },
  });
  await db.joinRequest.create({
    data: {
      ownerId,
      propertyId: firstProperty,
      name: "Manoj Kumar",
      phone: "9811122235",
      idType: "Aadhaar",
      idNumber: "XXXX XXXX 7788",
      occupation: "Student",
      permanentAddress: "Main Road, Tumakuru",
      emergencyName: "Father",
      emergencyPhone: "9811100000",
    },
  });
  // Current tenants who filled the "already live here" form and wait for the manager: some clean, some that need a closer look.
  const claimBase = {
    ownerId,
    existing: true,
    agreementAt: addDays(now, -2),
    agreementDays: 30,
    language: "en",
  } as const;
  const hex = () =>
    Array.from(
      { length: 32 },
      () => "0123456789abcdef"[Math.floor(Math.random() * 16)],
    ).join("");
  const samples: {
    name: string;
    phone: string;
    gender: "MALE" | "FEMALE";
    bed: number;
    ago: number;
    rent: number;
    deposit: number;
    id: string | null;
    leaveIn?: number;
  }[] = [
    {
      name: "Anil Menon",
      phone: "9845011201",
      gender: "MALE",
      bed: 3,
      ago: 330,
      rent: 7500,
      deposit: 15000,
      id: "XXXX XXXX 5101",
    },
    {
      name: "Bhaskar Rao",
      phone: "9845011202",
      gender: "MALE",
      bed: 6,
      ago: 210,
      rent: 9000,
      deposit: 18000,
      id: "XXXX XXXX 5102",
    },
    {
      name: "Farah Sheikh",
      phone: "9822011203",
      gender: "FEMALE",
      bed: 11,
      ago: 400,
      rent: 8500,
      deposit: 17000,
      id: "XXXX XXXX 5103",
      leaveIn: 45,
    },
    {
      name: "Chetan Iyer",
      phone: "9845011204",
      gender: "MALE",
      bed: 15,
      ago: 160,
      rent: 6500,
      deposit: 13000,
      id: "XXXX XXXX 5104",
    },
    {
      name: "Deepak Nair",
      phone: "9845011205",
      gender: "MALE",
      bed: 16,
      ago: 95,
      rent: 8000,
      deposit: 0,
      id: "XXXX XXXX 5105",
    },
    {
      name: "Eshwar Pillai",
      phone: "9845011206",
      gender: "MALE",
      bed: 17,
      ago: 500,
      rent: 8000,
      deposit: 16000,
      id: "XXXX XXXX 4000",
    },
    {
      name: "Gauri Kulkarni",
      phone: "9822011207",
      gender: "FEMALE",
      bed: 13,
      ago: -20,
      rent: 7000,
      deposit: 14000,
      id: null,
    },
    {
      name: "Hema Reddy",
      phone: "9845011122",
      gender: "FEMALE",
      bed: 14,
      ago: 280,
      rent: 7000,
      deposit: 14000,
      id: "XXXX XXXX 5108",
    },
  ];
  for (const x of samples) {
    const bed = beds[x.bed];
    await db.joinRequest.create({
      data: {
        ...claimBase,
        propertyId: bed.propertyId,
        bedId: bed.id,
        name: x.name,
        phone: x.phone,
        gender: x.gender,
        idType: x.id ? "Aadhaar" : null,
        idNumber: x.id,
        occupation: "Working professional",
        moveInDate: addDays(now, -x.ago),
        claimedRent: x.rent,
        claimedDeposit: x.deposit,
        payToken: hex(),
        ...(x.leaveIn
          ? {
              leaveDate: addDays(now, x.leaveIn),
              leaveNote: "Moving to my home town",
            }
          : {}),
        createdAt: addDays(now, -1),
      },
    });
  }
}
