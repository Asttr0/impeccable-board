package com.impeccableboard;

import jakarta.ws.rs.ApplicationPath;
import jakarta.ws.rs.core.Application;

/** Jakarta REST entry point: every resource lives under /api. */
@ApplicationPath("/api")
public class BoardApplication extends Application {
}
