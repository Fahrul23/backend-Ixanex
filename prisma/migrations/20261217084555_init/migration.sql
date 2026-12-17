-- CreateTable
CREATE TABLE `module_map` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `magic` INTEGER NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `color` VARCHAR(20) NOT NULL DEFAULT '#94A3B8',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `module_map_magic_key`(`magic`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `snapshots_latest` (
    `alias` VARCHAR(100) NOT NULL,
    `seq` INTEGER NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL,
    `payload` JSON NOT NULL,

    PRIMARY KEY (`alias`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `positions_live` (
    `ticket` BIGINT UNSIGNED NOT NULL,
    `alias` VARCHAR(100) NOT NULL,
    `magic` INTEGER NOT NULL,
    `moduleName` VARCHAR(100) NOT NULL,
    `symbol` VARCHAR(50) NOT NULL,
    `type` VARCHAR(10) NOT NULL,
    `lot` DECIMAL(10, 2) NOT NULL,
    `openTime` DATETIME(3) NOT NULL,
    `openPrice` DECIMAL(18, 5) NOT NULL,
    `priceNow` DECIMAL(18, 5) NOT NULL,
    `sl` DECIMAL(18, 5) NOT NULL,
    `tp` DECIMAL(18, 5) NOT NULL,
    `locked` BOOLEAN NOT NULL DEFAULT false,
    `profit` DECIMAL(14, 2) NOT NULL,
    `swap` DECIMAL(14, 2) NOT NULL,
    `commission` DECIMAL(14, 2) NOT NULL,
    `comment` TEXT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `positions_live_alias_idx`(`alias`),
    PRIMARY KEY (`ticket`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trades` (
    `positionId` BIGINT UNSIGNED NOT NULL,
    `alias` VARCHAR(100) NOT NULL,
    `magic` INTEGER NOT NULL,
    `moduleName` VARCHAR(100) NOT NULL,
    `symbol` VARCHAR(50) NOT NULL,
    `type` VARCHAR(10) NOT NULL,
    `lot` DECIMAL(10, 2) NOT NULL,
    `openTime` DATETIME(3) NOT NULL,
    `closeTime` DATETIME(3) NOT NULL,
    `openPrice` DECIMAL(18, 5) NOT NULL,
    `closePrice` DECIMAL(18, 5) NOT NULL,
    `slInitial` DECIMAL(18, 5) NOT NULL,
    `profit` DECIMAL(14, 2) NOT NULL,
    `commission` DECIMAL(14, 2) NOT NULL,
    `swap` DECIMAL(14, 2) NOT NULL,
    `comment` TEXT NULL,
    `closeReason` VARCHAR(50) NULL,
    `balanceAfter` DECIMAL(14, 2) NULL,
    `pips` DECIMAL(10, 1) NULL,
    `riskPct` DECIMAL(8, 4) NULL,
    `rMultiple` DECIMAL(8, 2) NULL,
    `session` VARCHAR(20) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `trades_alias_idx`(`alias`),
    INDEX `trades_alias_closeTime_idx`(`alias`, `closeTime`),
    INDEX `trades_alias_symbol_idx`(`alias`, `symbol`),
    PRIMARY KEY (`positionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `equity_points` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `alias` VARCHAR(100) NOT NULL,
    `t` DATETIME(3) NOT NULL,
    `balance` DECIMAL(14, 2) NOT NULL,
    `equity` DECIMAL(14, 2) NOT NULL,

    INDEX `equity_points_alias_t_idx`(`alias`, `t`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_keys` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `label` VARCHAR(100) NOT NULL,
    `keyHash` VARCHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `revoked` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `api_keys_keyHash_key`(`keyHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `settings` (
    `key` VARCHAR(100) NOT NULL,
    `value` VARCHAR(255) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
