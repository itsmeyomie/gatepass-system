package com.dessra.gatepass.data

object DepartmentUtil {
    fun normalize(value: String?): String =
        value?.trim()?.replace(Regex("\\s+"), " ").orEmpty()

    fun matches(a: String?, b: String?): Boolean {
        val left = normalize(a).lowercase()
        val right = normalize(b).lowercase()
        return left.isNotEmpty() && left == right
    }
}
