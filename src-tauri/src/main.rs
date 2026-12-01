// Escritorio solo sirve para probar la ventana; la app se publica para Android.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tramo_lib::run()
}
