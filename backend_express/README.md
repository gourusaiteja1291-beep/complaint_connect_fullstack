# Complaint Connect - Backend (Express + MySQL)

## Setup

1. Copy `.env.example` to `.env` and fill your MySQL credentials.
2. Create the database and tables by running the `schema.sql` in MySQL Workbench or via CLI:
   `mysql -u root -p < schema.sql`
3. Install dependencies:
   ```
   npm install
   ```
4. Run the server:
   ```
   npm run dev
   ```
5. Point your frontend's API calls to `http://localhost:5000/api/...`

## API
- `GET /api/complaints` - list complaints
- `POST /api/complaints` - create complaint { name, type, desc }
- `PUT /api/complaints/:id` - update complaint { status, assigned_to }
- `GET /api/employees` - list employees


-- Schema updated to include `assigned_time` in `complaints` table to match frontend assignment tracking.
