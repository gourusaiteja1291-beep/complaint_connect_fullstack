-- Database: complaint_connect
CREATE DATABASE IF NOT EXISTS complaint_connect DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE complaint_connect;

CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150),
  role VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS complaints (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  type VARCHAR(100),
  `desc` TEXT,
  status VARCHAR(50) DEFAULT 'Submitted',
  assigned_to VARCHAR(150) DEFAULT NULL,
  assigned_time DATETIME DEFAULT NULL,
  date DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Sample employees
INSERT INTO employees (name, email, role) VALUES
('Alice Johnson','alice@example.com','Support'),
('Bob Singh','bob@example.com','Technician'),
('Carol Kumar','carol@example.com','Admin');

ALTER TABLE complaints
ADD COLUMN roll_number VARCHAR(20) AFTER name;