package it.zerko.terraformingmars;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.PushbackInputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.zip.GZIPInputStream;

/**
 * The games in the server's database on this phone, for the menu's "Delete a saved game". Every move of a game is kept
 * as a save of its own, so a game takes room until it is deleted here.
 */
final class SavedGames {
  private static final String DATABASE = "db/files";
  private static final String PREFERENCES = "saved-games";
  private static final String TO_DELETE = "toDelete";
  /** Where the server keeps something about a game beside its newest save and its history. */
  private static final String[] OTHER_FOLDERS = {"completed", "marks", "analysis"};

  private static final class Game {
    String id;
    String label;
    long played;
  }

  private SavedGames() {
  }

  /**
   * Asks which game to delete and then runs `restart`. The game is deleted by `deleteChosen` after it: the running
   * server has its games in memory, and it cannot be restarted inside this process.
   */
  static void chooseAndDelete(Activity activity, Runnable restart) {
    new Thread(() -> {
      File database = new File(ProjectInstaller.projectDir(activity), DATABASE);
      List<Game> games = list(activity, database);
      activity.runOnUiThread(() -> choose(activity, games, restart));
    }, "saved-games").start();
  }

  /** Deletes the game chosen before the app restarted. Only while no server runs. */
  static void deleteChosen(Context context) {
    SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    String id = preferences.getString(TO_DELETE, null);
    if (id == null) {
      return;
    }
    File database = new File(ProjectInstaller.projectDir(context), DATABASE);
    for (File file : filesOf(database, id, listOrEmpty(new File(database, "history")))) {
      if (!file.delete()) {
        AppLog.w("Cannot delete " + file);
      }
    }
    preferences.edit().remove(TO_DELETE).apply();
    AppLog.i("Deleted the saved game " + id);
  }

  /** The contents of a file of the database, which the server gzips. */
  static InputStream open(File file) throws IOException {
    PushbackInputStream in = new PushbackInputStream(new FileInputStream(file), 2);
    byte[] start = new byte[2];
    int read = in.read(start);
    if (read > 0) {
      in.unread(start, 0, read);
    }
    boolean isGzipped = read == 2 && start[0] == (byte) 0x1f && start[1] == (byte) 0x8b;
    return isGzipped ? new GZIPInputStream(in) : in;
  }

  private static void choose(Activity activity, List<Game> games, Runnable restart) {
    if (games.isEmpty()) {
      Toast.makeText(activity, R.string.no_saved_games, Toast.LENGTH_SHORT).show();
      return;
    }
    CharSequence[] labels = new CharSequence[games.size()];
    for (int i = 0; i < labels.length; i++) {
      labels[i] = games.get(i).label;
    }
    new AlertDialog.Builder(activity)
        .setTitle(R.string.menu_delete_game)
        .setItems(labels, (dialog, which) -> new AlertDialog.Builder(activity)
            .setTitle(R.string.delete_game_title)
            .setMessage(games.get(which).label)
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.delete, (confirmation, button) -> {
              // Written at once: the process ends right after
              activity.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).edit().putString(TO_DELETE, games.get(which).id).commit();
              restart.run();
            })
            .show())
        .setNegativeButton(android.R.string.cancel, null)
        .show();
  }

  /** The files of one game that are there: its newest save, its history and what else the server keeps about it. */
  private static List<File> filesOf(File database, String id, File[] history) {
    List<File> files = new ArrayList<>();
    for (String folder : OTHER_FOLDERS) {
      File file = new File(new File(database, folder), id + ".json");
      if (file.isFile()) {
        files.add(file);
      }
    }
    for (File save : history) {
      if (save.getName().startsWith(id + "-")) {
        files.add(save);
      }
    }
    // Last: a game whose deletion was interrupted stays in the list
    files.add(new File(database, id + ".json"));
    return files;
  }

  /** The saved games, the one played last first. */
  private static List<Game> list(Activity activity, File database) {
    List<Game> games = new ArrayList<>();
    File[] history = listOrEmpty(new File(database, "history"));
    for (File newest : listOrEmpty(database)) {
      String name = newest.getName();
      if (!newest.isFile() || !name.startsWith("g") || !name.endsWith(".json")) {
        continue;
      }
      Game game = new Game();
      game.id = name.substring(0, name.length() - ".json".length());
      game.played = newest.lastModified();
      long bytes = 0;
      for (File file : filesOf(database, game.id, history)) {
        bytes += file.length();
      }
      game.label = describe(activity, newest, game.id) + "\n"
          + new SimpleDateFormat("d MMM HH:mm", Locale.getDefault()).format(new Date(game.played))
          + String.format(Locale.getDefault(), ", %.1f MB", bytes / 1e6);
      games.add(game);
    }
    Collections.sort(games, (a, b) -> Long.compare(b.played, a.played));
    return games;
  }

  /** What tells a game from the others: the map, how far it got and how many computer players it has. */
  private static String describe(Activity activity, File newest, String id) {
    try (InputStream in = open(newest)) {
      ByteArrayOutputStream text = new ByteArrayOutputStream();
      byte[] buffer = new byte[64 * 1024];
      int read;
      while ((read = in.read(buffer)) != -1) {
        text.write(buffer, 0, read);
      }
      JSONObject game = new JSONObject(new String(text.toByteArray(), StandardCharsets.UTF_8));
      JSONArray players = game.getJSONArray("players");
      int bots = 0;
      for (int i = 0; i < players.length(); i++) {
        if (players.getJSONObject(i).optBoolean("isBot")) {
          bots++;
        }
      }
      return activity.getString(
          "end".equals(game.optString("phase")) ? R.string.saved_game_finished : R.string.saved_game,
          game.getJSONObject("gameOptions").optString("boardName"), game.optInt("generation"), bots);
    } catch (IOException | JSONException e) {
      AppLog.w("Cannot read " + newest + ": " + e.getMessage());
      return id;
    }
  }

  private static File[] listOrEmpty(File dir) {
    File[] children = dir.listFiles();
    return children == null ? new File[0] : children;
  }
}
