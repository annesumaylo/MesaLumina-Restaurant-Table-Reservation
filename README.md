# My system: MesaLumina: Restaurant Table Reservation

**Developer:** Mitch Ann Ceñal (BSIT-3A)

### The problem in my own words

The restaurant currently accepts reservations through phone calls and records them on a whiteboard. This can cause problems, especially on weekends, when large groups arrive but their reserved tables are already given to other customers. Sometimes, smaller tables are also left unused. MesaLumina will help organize reservations by checking the number of guests, available tables, and selected time slots to avoid booking conflicts.

### Roles

| Role | What they can do |
|---|---|
| Host Staff | Manage tables, time slots, and all reservations. They can also update reservation status and mark guests as arrived or no-show. |
| Diner | Create reservations, view their own reservations, and cancel only their own bookings. |

### Resources (my database tables)

| Resource | Fields |
|---|---|
| Tables | id, table_number, seat_count, status |
| Time Slots | id, slot_name, start_time, end_time |
| Reservations | id, diner_id, table_id, slot_id, party_size, reservation_date, status |

### Key feature

The system automatically selects the smallest available table that can accommodate the diner's number of guests for the chosen time slot. If no suitable table is available, the system will reject the reservation. This checking must be done in PHP to prevent double bookings and ensure that users cannot bypass the reservation rules by changing something in React.

### Rules (who can do what)

- Only Host Staff can add, view, update, and delete restaurant tables and time slots.
- Host Staff can manage all reservations and mark guests as arrived or no-show.
- Diners can create reservations and view only their own bookings.
- Diners can cancel only their own reservations.
- The system must assign the smallest available table that fits the party size.
- The system must reject a reservation if no suitable table is available for the selected time slot.
- Every user must log in, and PHP must verify their role before allowing access to protected actions.